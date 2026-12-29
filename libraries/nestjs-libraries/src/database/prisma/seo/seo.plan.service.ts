import { HttpException, Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import { SeoAuditRepository } from '@post0/nestjs-libraries/database/prisma/seo/seo.audit.repository';
import { SeoRepository } from '@post0/nestjs-libraries/database/prisma/seo/seo.repository';
import { SeoService } from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { toTracking } from '@post0/nestjs-libraries/database/prisma/seo/seo.rank.tracker.service';
import {
  basisOf,
  measured,
  metricOf,
  pickPlan,
  PLAN_SHOWN_WEEKS,
  planCandidates,
  planDetail,
  PlanEvidence,
  planResults,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.plan';
import {
  bare,
  rankRows,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.summary';
import type { BrandMatch } from '@post0/nestjs-libraries/database/prisma/seo/seo.matching';
import {
  MarkSeoPlanDoneDto,
  SeoAuditReport,
  SeoKeyword,
  SeoMarket,
  SeoPlan,
  SeoRank,
  SeoWebsiteSearch,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

const NOT_THERE = 'This is no longer in your plan.';

const readAnswer = ({
  question,
  engine,
  status,
  brands,
  others,
}: {
  question: string;
  engine: string;
  status: string;
  brands: string | null;
  others: string | null;
}) => ({
  question,
  engine,
  status,
  brands: JSON.parse(brands || '[]') as BrandMatch[],
  others: others ? (JSON.parse(others) as string[]) : null,
});

// What the Overview advises to do next, and how the advice marked done went.
// It asks no provider and no model, and charges nothing
@Injectable()
export class SeoPlanService {
  constructor(
    private _seoRepository: SeoRepository,
    private _seoAuditRepository: SeoAuditRepository,
    private _seoService: SeoService
  ) {}

  // the weekly AI check when there is one, else the last check run by hand
  private async aiEvidence(org: string): Promise<PlanEvidence['ai']> {
    const tracker = await this._seoRepository.getTracker(org);
    if (tracker) {
      const run = tracker.checks.find((p) => p.status === 'done');
      return {
        tracking: true,
        run: run
          ? {
              checkId: run.id,
              brand: tracker.brand,
              date: run.createdAt,
              answers: run.answers
                .filter((p) => tracker.questions.includes(p.question))
                .map(readAnswer),
            }
          : null,
      };
    }

    const last = (await this._seoRepository.getChecks(org)).find(
      (p) => p.status === 'done'
    );
    const check = last && (await this._seoRepository.getCheck(org, last.id));
    return {
      tracking: false,
      run: check
        ? {
            checkId: check.id,
            brand: check.brand,
            date: check.createdAt,
            answers: check.answers.map(readAnswer),
          }
        : null,
    };
  }

  // the weekly rank tracking when there is one, else the last check by hand
  private async rankEvidence(org: string): Promise<PlanEvidence['ranks']> {
    const tracker = await this._seoRepository.getRankTracker(org);
    if (tracker) {
      const { domain, market, rows, latest } = toTracking(tracker);
      return {
        tracking: true,
        domain,
        market,
        checkedAt: latest ? new Date(latest.date) : null,
        rows,
      };
    }

    const last = (await this._seoRepository.getLookups(org, 'ranks')).find(
      (p) => p.status === 'done'
    );
    const lookup = last && (await this._seoRepository.getLookup(org, last.id));
    if (!lookup?.result) {
      return {
        tracking: false,
        domain: null,
        market: null,
        checkedAt: null,
        rows: [],
      };
    }
    const { domain, market, keywords } = JSON.parse(lookup.input);
    return {
      tracking: false,
      domain,
      market,
      checkedAt: lookup.createdAt,
      rows: rankRows(keywords, [
        {
          date: lookup.createdAt,
          ranks: JSON.parse(lookup.result) as SeoRank[],
        },
      ]),
    };
  }

  private async websiteEvidence(org: string): Promise<PlanEvidence['website']> {
    const site = await this._seoRepository.getWebsite(org);
    if (!site) {
      return null;
    }
    const listed = await this._seoRepository.getSiteSearches(
      org,
      site.domain,
      site.market
    );
    return {
      domain: site.domain,
      market: site.market as SeoMarket,
      listedAt: listed?.searchesAt ?? null,
      searches: JSON.parse(listed?.searches || '[]') as SeoWebsiteSearch[],
    };
  }

  // The advice is read from the website checked last: from the newest check that
  // read all it set out to, else from the newest cut short. What a cut short one
  // did not find may still be there
  private async auditEvidence(org: string) {
    const audits = await this._seoAuditRepository.getAudits(org);
    const done = audits.filter((p) => p.status === 'done');
    const latest = done[0] ? bare(done[0].domain) : '';
    const whole = new Map<string, NonNullable<PlanEvidence['audit']>>();
    let cut: PlanEvidence['audit'] = null;

    for (const { id, domain, score, createdAt } of done) {
      const site = bare(domain);
      if (whole.has(site)) {
        continue;
      }
      const report = (await this._seoAuditRepository.getAudit(org, id))
        ?.report as SeoAuditReport | null | undefined;
      if (!report) {
        continue;
      }
      const check = { domain, date: createdAt, issues: report.issues };
      if (
        score !== null &&
        report.limit !== 'busy' &&
        report.limit !== 'time'
      ) {
        whole.set(site, check);
      } else if (site === latest) {
        cut ??= check;
      }
    }

    return {
      audit: whole.get(latest) ?? cut,
      wholeAudits: [...whole.values()],
      auditRunning: audits[0]?.status === 'running',
    };
  }

  // the newest number of searches of each keyword looked up before, by the
  // country it was counted in
  private async volumes(org: string) {
    const lookups = await this._seoRepository.getKeywordResults(org);
    const volumes = new Map<string, number>();
    for (const { input, result } of lookups) {
      const { market } = JSON.parse(input);
      for (const { keyword, volume } of JSON.parse(
        result || '[]'
      ) as SeoKeyword[]) {
        const key = `${market}:${keyword.toLowerCase()}`;
        if (!volumes.has(key)) {
          volumes.set(key, volume);
        }
      }
    }
    return volumes;
  }

  private async evidence(org: string): Promise<PlanEvidence> {
    const [ai, ranks, website, audits, volumes] = await Promise.all([
      this.aiEvidence(org),
      this.rankEvidence(org),
      this.websiteEvidence(org),
      this.auditEvidence(org),
      this.volumes(org),
    ]);
    return { ai, ranks, website, ...audits, volumes };
  }

  async get(org: string): Promise<SeoPlan> {
    this._seoService.assertEnabled(org);
    const now = new Date();
    const [evidence, done] = await Promise.all([
      this.evidence(org),
      this._seoRepository.getPlanDone(
        org,
        dayjs(now).subtract(PLAN_SHOWN_WEEKS, 'week').toDate()
      ),
    ]);

    return {
      ...pickPlan(planCandidates(evidence, now), done, now),
      done: planResults(done, evidence, now),
      detail: planDetail(evidence),
    };
  }

  // Only advice the stored data gives now can be marked, so nothing a browser
  // sends is kept but which one it was
  async markDone(org: string, { key }: MarkSeoPlanDoneDto) {
    this._seoService.assertEnabled(org);
    const evidence = await this.evidence(org);
    const item = planCandidates(evidence, new Date()).find(
      (p) => p.key === key
    );
    if (!item) {
      throw new HttpException(NOT_THERE, 404);
    }

    const { key: _key, source: _source, ...action } = item;
    // advice still given is read from what still covers it
    const reading = measured(action, evidence);
    const before = typeof reading === 'string' ? null : reading;
    await this._seoRepository.savePlanDone(org, key, {
      action: JSON.stringify(action),
      metric: metricOf(action),
      value: before?.value ?? null,
      valueAt: before?.date ?? null,
      basis: basisOf(action, evidence),
      doneAt: new Date(),
    });
    return { key };
  }

  async undo(org: string, id: string) {
    this._seoService.assertEnabled(org);
    await this._seoRepository.deletePlanDone(org, id);
    return { id };
  }
}
