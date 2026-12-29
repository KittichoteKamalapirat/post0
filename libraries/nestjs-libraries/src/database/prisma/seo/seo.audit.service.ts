import { HttpException, Injectable } from '@nestjs/common';
import { TypedSearchAttributes } from '@temporalio/common';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { TemporalService } from 'nestjs-temporal-core';
import { SeoService } from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { seoOrgs } from '@post0/nestjs-libraries/database/prisma/seo/seo.orgs';
import {
  SeoAudit,
  SeoAuditDetail,
  SeoAuditFinding,
  SeoAuditList,
  SeoAuditReport,
  SeoAuditStatus,
  SeoWebsiteDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { SiteCheckService } from '@post0/nestjs-libraries/site-check/site-check.service';
import { organizationId } from '@post0/nestjs-libraries/temporal/temporal.search.attribute';
import { SeoAuditCrawler, SeoAuditRow } from './seo.audit.crawler';
import { pageSeverity, seoAuditReport } from './seo.audit.findings';
import { SeoAuditPageFacts } from './seo.audit.page';
import { SeoAuditRepository } from './seo.audit.repository';

dayjs.extend(utc);

// Free for the customer, but each one reads many pages of a website
const AUDITS_PER_DAY = 3;
const KEPT_AUDITS = 10;
const DEFAULT_PAGES = 50;
const MOST_PAGES = 200;
const PAGES_PER_VIEW = 20;
// Every page read moves a running audit on. One still for longer than the
// workflow allows the reading, the wait for a turn included, has been cut off
const STILL_MINUTES = 40;
const START_LOCK_SECONDS = 30;
const CUT_OFF =
  'This check did not finish. Please run it again in a few minutes.';
const CANNOT_START =
  'Website checks cannot run right now. Please try again later.';

export const auditMaxPages = () => {
  const set = Number(process.env.POST0_SITE_AUDIT_MAX_PAGES);
  return Number.isInteger(set) && set > 0
    ? Math.min(set, MOST_PAGES)
    : DEFAULT_PAGES;
};

const view = (audit: {
  id: string;
  domain: string;
  status: string;
  maxPages: number;
  pagesRead: number;
  score: number | null;
  error: string | null;
  createdAt: Date;
}): SeoAudit => ({
  id: audit.id,
  domain: audit.domain,
  status: audit.status as SeoAuditStatus,
  maxPages: audit.maxPages,
  pagesRead: audit.pagesRead,
  score: audit.score,
  error: audit.error,
  createdAt: audit.createdAt.toISOString(),
});

@Injectable()
export class SeoAuditService {
  constructor(
    private _repository: SeoAuditRepository,
    private _crawler: SeoAuditCrawler,
    private _siteCheckService: SiteCheckService,
    private _seoService: SeoService,
    private _temporalService: TemporalService
  ) {}

  async start(org: string, { domain }: SeoWebsiteDto) {
    this._seoService.assertEnabled(org);
    const site = this._siteCheckService.address(domain);
    const client = this._temporalService.client?.getRawClient();
    if (!client) {
      throw new HttpException(CANNOT_START, 503);
    }

    const audit = await this._seoService.withLock(
      `seoAuditStart:${org}`,
      START_LOCK_SECONDS,
      'A website check is starting. Try again in a moment.',
      async () => {
        await this.closeCutOff(org);
        if ((await this._repository.getRunningAudits(org)).length) {
          throw new HttpException(
            'A website check is already running. Wait for it to finish, or stop it.',
            409
          );
        }
        const today = dayjs.utc().startOf('day').toDate();
        if (
          (await this._repository.countAuditsSince(org, today)) >=
          AUDITS_PER_DAY
        ) {
          throw new HttpException(
            `You can check every page ${AUDITS_PER_DAY} times a day. Try again tomorrow.`,
            429
          );
        }
        const created = await this._repository.createAudit(
          org,
          site.hostname,
          auditMaxPages()
        );
        await this._repository.deleteOldAudits(org, KEPT_AUDITS);
        return created;
      }
    );

    try {
      await client.workflow.start('seoSiteAuditWorkflow', {
        workflowId: `seo-audit-${audit.id}`,
        taskQueue: 'main',
        args: [{ organizationId: org, auditId: audit.id }],
        typedSearchAttributes: new TypedSearchAttributes([
          { key: organizationId, value: org },
        ]),
      });
    } catch (err) {
      console.error(`Could not start site audit ${audit.id}:`, err);
      // nothing ran, so there is nothing to show or to count
      await this._repository.deleteAudit(org, audit.id);
      throw new HttpException(CANNOT_START, 503);
    }
    return { id: audit.id };
  }

  async list(org: string): Promise<SeoAuditList> {
    this._seoService.assertEnabled(org);
    await this.closeCutOff(org);
    return {
      maxPages: auditMaxPages(),
      perDay: AUDITS_PER_DAY,
      audits: (await this._repository.getAudits(org)).map(view),
    };
  }

  async get(org: string, id: string, page?: number): Promise<SeoAuditDetail> {
    this._seoService.assertEnabled(org);
    await this.closeCutOff(org);
    const audit = await this.find(org, id);
    const report = audit.report as SeoAuditReport | null;
    // findings are written when the audit finishes. The rows are large, and
    // neither the screen nor the chat tool shows them: read only when asked for
    const rows =
      report && page
        ? await this._repository.getPages(
            org,
            id,
            (page - 1) * PAGES_PER_VIEW,
            PAGES_PER_VIEW
          )
        : [];
    return {
      ...view(audit),
      report,
      page: page ?? null,
      pageCount: report ? Math.ceil(audit.pagesRead / PAGES_PER_VIEW) : 0,
      pages: rows.map((row) => {
        const facts = row.facts as unknown as SeoAuditPageFacts;
        const findings = row.findings as unknown as SeoAuditFinding[];
        return {
          url: facts.content ? facts.finalUrl : row.url,
          severity: pageSeverity(findings),
          findings,
        };
      }),
    };
  }

  // the background work notices at its next page, and stops
  async cancel(org: string, id: string) {
    this._seoService.assertEnabled(org);
    await this.find(org, id);
    await this._repository.endAudit(org, id, { status: 'cancelled' });
    return { id };
  }

  // What the background work does. A try that follows another one keeps the
  // pages already read. `signal` aborts when the server gave up on this try
  async run(org: string, id: string, signal?: AbortSignal) {
    const audit = await this._repository.getAudit(org, id);
    if (audit?.status !== 'running') {
      return;
    }
    // asked for before the list left this workspace out, and closed unread
    if (seoOrgs()?.includes(org) === false) {
      return this.fail(org, id);
    }
    const known = (await this._repository.getCrawled(
      org,
      id
    )) as unknown as SeoAuditRow[];
    let position = known.length;
    const crawl = await this._crawler.crawl(
      this._siteCheckService.address(audit.domain),
      {
        maxPages: audit.maxPages,
        known,
        signal,
        goOn: async () =>
          (await this._repository.getAudit(org, id))?.status === 'running',
        onPage: async (row) =>
          !signal?.aborted &&
          this._repository.addPage(org, id, {
            ...row,
            position: position++,
          }),
      }
    );
    // what an abandoned try made of the website is not to be believed
    if (signal?.aborted || 'stopped' in crawl) {
      return;
    }
    if ('refused' in crawl) {
      await this._repository.endAudit(org, id, {
        status: 'failed',
        error: crawl.refused,
      });
      return;
    }
    const { score, report, findings } = seoAuditReport(crawl);
    await this._repository.finishAudit(org, id, {
      score,
      report,
      findings,
      aliases: crawl.rows.filter((p) => p.facts.alias).map((p) => p.url),
    });
  }

  async fail(org: string, id: string) {
    await this._repository.endAudit(org, id, {
      status: 'failed',
      error: CUT_OFF,
      cutOff: true,
    });
  }

  private async find(org: string, id: string) {
    const audit = await this._repository.getAudit(org, id);
    if (!audit) {
      throw new HttpException('Website check not found', 404);
    }
    return audit;
  }

  // an audit whose server stopped must not stay "running" for good
  private async closeCutOff(org: string) {
    const still = dayjs().subtract(STILL_MINUTES, 'minute');
    for (const audit of await this._repository.getRunningAudits(org)) {
      if (still.isAfter(audit.updatedAt)) {
        await this.fail(org, audit.id);
      }
    }
  }
}
