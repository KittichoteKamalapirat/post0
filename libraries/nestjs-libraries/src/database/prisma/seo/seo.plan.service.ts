import { HttpException, Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import { maxBy, memoize } from 'lodash';
import { SeoAuditRepository } from '@post0/nestjs-libraries/database/prisma/seo/seo.audit.repository';
import { SeoRepository } from '@post0/nestjs-libraries/database/prisma/seo/seo.repository';
import { SeoService } from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { toTracking } from '@post0/nestjs-libraries/database/prisma/seo/seo.rank.tracker.service';
import { NO_WEBSITE_NUMBERS } from '@post0/nestjs-libraries/database/prisma/seo/seo.lookup.service';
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
  planSteps,
  planVerdicts,
  VerdictEvidence,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.plan';
import {
  bare,
  rankRows,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.summary';
import type { BrandMatch } from '@post0/nestjs-libraries/database/prisma/seo/seo.matching';
import {
  LoadSeoWebsiteDto,
  MarkSeoPlanDoneDto,
  SeoAuditReport,
  SeoKeyword,
  SeoMarket,
  SeoPlan,
  SeoRank,
  SeoWebsiteSearch,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

const NOT_THERE = 'This is no longer in your plan.';

type Read = Awaited<ReturnType<SeoPlanService['read']>>;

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

  // the stored rows the plan and the three answers are both read from. Each is
  // read once a request, as the page asks for the plan while something runs
  private async read(org: string) {
    // first, so that what was cut off is not read as running
    const running = await this._seoService.closeCutOffLookups(org);
    const [tracker, checks, audits, ranks, website, loads, volumes] =
      await Promise.all([
        this._seoRepository.getTracker(org),
        this._seoRepository.getChecks(org),
        this._seoAuditRepository.getAudits(org),
        this.rankEvidence(org),
        this.websiteEvidence(org),
        this.websiteLoads(org),
        this.volumes(org),
      ]);
    return {
      running,
      tracker,
      checks,
      audits,
      ranks,
      website,
      loads,
      volumes,
      getCheck: memoize((id: string) => this._seoRepository.getCheck(org, id)),
      getAudit: memoize((id: string) =>
        this._seoAuditRepository.getAudit(org, id)
      ),
    };
  }

  // The newest finished check of one website, asked every week or by hand. With
  // no `of`, of the website asked every week, else of any
  private async aiEvidence(
    { tracker, checks, getCheck }: Read,
    of?: string
  ): Promise<PlanEvidence['ai']> {
    const website = of ?? (tracker ? bare(tracker.domain) : undefined);
    const tracking = !!tracker && bare(tracker.domain) === website;
    const isDone = (p: { status: string; domain?: string }) =>
      p.status === 'done' && (!website || bare(p.domain!) === website);
    // the weekly ones too, as checks run by hand can push them off the list
    const weekly = tracking
      ? tracker.checks.filter((p) => p.status === 'done')
      : [];
    const last = maxBy([...weekly, ...checks.filter(isDone)], 'createdAt');
    const asked = weekly.find((p) => p.id === last?.id);
    const byHand = last && !asked ? await getCheck(last.id) : null;

    if (asked) {
      return {
        tracking,
        run: {
          checkId: asked.id,
          brand: tracker!.brand,
          date: asked.createdAt,
          answers: asked.answers
            .filter((p) => tracker!.questions.includes(p.question))
            .map(readAnswer),
        },
      };
    }
    return {
      tracking,
      run: byHand
        ? {
            checkId: byHand.id,
            brand: byHand.brand,
            date: byHand.createdAt,
            answers: byHand.answers.map(readAnswer),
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

  // the website followed, with the newest counts it has
  private async websiteEvidence(org: string) {
    const site = await this._seoRepository.getWebsite(org);
    if (!site) {
      return null;
    }
    const [points, listed] = await Promise.all([
      this._seoRepository.getSiteSnapshots(org, site.domain, site.market),
      this._seoRepository.getSiteSearches(org, site.domain, site.market),
    ]);
    const newest = points[points.length - 1];
    return {
      domain: site.domain,
      market: site.market as SeoMarket,
      measuredAt: newest?.updatedAt ?? null,
      numbers: newest
        ? {
            keywords: newest.keywords,
            top3: newest.top3,
            from4To10: newest.from4To10,
            from11To20: newest.from11To20,
            from21To100: newest.from21To100,
            measuredAt: newest.updatedAt,
          }
        : null,
      listedAt: listed?.searchesAt ?? null,
      searches: JSON.parse(listed?.searches || '[]') as SeoWebsiteSearch[],
    };
  }

  private async websiteLoads(org: string) {
    return (await this._seoRepository.getWebsiteLoads(org)).map(
      ({ input, ...load }) => ({
        ...(JSON.parse(input) as LoadSeoWebsiteDto & { history?: boolean }),
        ...load,
      })
    );
  }

  // The advice is read from the website checked last, or from `of`: from the
  // newest check that read all it set out to, else from the newest cut short.
  // What a cut short one did not find may still be there
  private async auditEvidence({ audits, getAudit }: Read, of?: string) {
    const done = audits.filter((p) => p.status === 'done');
    const latest = of ?? (done[0] ? bare(done[0].domain) : '');
    const whole = new Map<string, NonNullable<VerdictEvidence['audit']>>();
    let cut: VerdictEvidence['audit'] = null;

    for (const { id, domain, score, createdAt } of done) {
      const site = bare(domain);
      if (whole.has(site)) {
        continue;
      }
      const report = (await getAudit(id))?.report as
        | SeoAuditReport
        | null
        | undefined;
      if (!report) {
        continue;
      }
      const check = {
        domain,
        date: createdAt,
        issues: report.issues,
        total: report.pages?.total,
        score,
        pages: report.pages,
        limited: report.limit === 'pages',
        whole:
          score !== null && report.limit !== 'busy' && report.limit !== 'time',
      };
      if (check.whole) {
        whole.set(site, check);
      } else if (site === latest) {
        cut ??= check;
      }
    }

    return {
      audit: whole.get(latest) ?? cut,
      cut: whole.has(latest) ? cut : null,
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

  private async evidence(read: Read): Promise<PlanEvidence> {
    const [ai, audits] = await Promise.all([
      this.aiEvidence(read),
      this.auditEvidence(read),
    ]);
    const { ranks, website, volumes } = read;
    return { ai, ranks, website, ...audits, volumes };
  }

  // The three answers are about one website: the one followed, else the one
  // tracked or checked last. The step under each is read from what is known of
  // that website only
  private async about(
    read: Read,
    all: PlanEvidence
  ): Promise<{ verdict: VerdictEvidence; evidence: PlanEvidence }> {
    const { tracker, checks, audits, running, ranks, website, loads } = read;
    const lastCheck = checks.find((p) => p.status !== 'failed');
    const lastAudit = audits.find((p) => p.status !== 'failed');
    const named =
      website?.domain ??
      (ranks.tracking ? ranks.domain : null) ??
      tracker?.domain ??
      lastCheck?.domain ??
      lastAudit?.domain;
    // where all that was tried failed, the answers say so about that website
    const tried =
      named ?? audits[0]?.domain ?? checks[0]?.domain ?? loads[0]?.domain;
    const domain = tried ? bare(tried) : null;
    const isOf = (other?: string) => !!other && bare(other) === domain;
    const loading = running.some((p) => p.kind === 'website');

    const [ai, audit] = await Promise.all([
      domain ? this.aiEvidence(read, domain) : null,
      domain ? this.auditEvidence(read, domain) : null,
    ]);
    // a first load that found nothing keeps no numbers and follows no website
    const empty = website
      ? undefined
      : loads.find((p) => p.error === NO_WEBSITE_NUMBERS && isOf(p.domain));
    const shown =
      website ??
      (empty
        ? {
            domain: empty.domain,
            market: empty.market,
            measuredAt: empty.createdAt,
            numbers: {
              keywords: 0,
              top3: 0,
              from4To10: 0,
              from11To20: 0,
              from21To100: 0,
              measuredAt: empty.createdAt,
            },
            listedAt: null,
            searches: [],
          }
        : null);
    const auditing = audits.some(
      (p) => p.status === 'running' && isOf(p.domain)
    );

    const failedCheck = maxBy(
      [
        ...checks.filter((p) => p.status === 'failed' && isOf(p.domain)),
        ...(tracker && isOf(tracker.domain)
          ? tracker.checks.filter((p) => p.status === 'failed')
          : []),
      ],
      'createdAt'
    );
    const failedLoad = loads.find(
      (p) =>
        p.status === 'failed' &&
        !p.history &&
        isOf(p.domain) &&
        (!website || p.market === website.market)
    );
    const failedAudit = audits.find(
      (p) => p.status === 'failed' && isOf(p.domain)
    );
    // a rank check of another website, or of one not known to be theirs, says
    // nothing about this one
    const own =
      ranks.domain && isOf(ranks.domain) ? ranks : { ...ranks, rows: [] };

    const verdict: VerdictEvidence = {
      domain,
      // a rank check run by hand may be of any website, and still is a check
      started: !!(named || loading || ranks.rows.length),
      asking:
        checks.find((p) => p.status === 'running' && isOf(p.domain))?.id ??
        null,
      loading,
      auditing,
      run: ai?.run ?? null,
      ranks: own,
      website: shown,
      audit: audit?.audit ?? null,
      cut: audit?.cut ?? null,
      failed: {
        ...(failedCheck && {
          ai: { date: failedCheck.createdAt, reason: null },
        }),
        ...(failedLoad && {
          google: { date: failedLoad.createdAt, reason: failedLoad.error },
        }),
        ...(failedAudit && {
          site: { date: failedAudit.createdAt, reason: failedAudit.error },
        }),
      },
    };
    if (!ai || !audit) {
      return { verdict, evidence: { ...all, ranks: own } };
    }

    return {
      verdict,
      evidence: {
        ...all,
        ai: { ...ai, elsewhere: !!tracker && bare(tracker.domain) !== domain },
        ranks: own,
        // a load that found nothing has been done, and is not to suggest again
        website: shown,
        ...audit,
        auditRunning: auditing,
      },
    };
  }

  async get(org: string): Promise<SeoPlan> {
    this._seoService.assertEnabled(org);
    const now = new Date();
    const read = await this.read(org);
    const [all, done] = await Promise.all([
      this.evidence(read),
      this._seoRepository.getPlanDone(
        org,
        dayjs(now).subtract(PLAN_SHOWN_WEEKS, 'week').toDate()
      ),
    ]);
    const { verdict, evidence } = await this.about(read, all);

    return {
      ...pickPlan(planCandidates(all, now), done, now),
      steps: planSteps(evidence, done, now),
      done: planResults(done, all, now, evidence),
      detail: planDetail(all),
      verdicts: planVerdicts(verdict, now),
    };
  }

  // Only advice the stored data gives now can be marked, so nothing a browser
  // sends is kept but which one it was
  async markDone(org: string, { key }: MarkSeoPlanDoneDto) {
    this._seoService.assertEnabled(org);
    const read = await this.read(org);
    const all = await this.evidence(read);
    const { evidence: own } = await this.about(read, all);
    // the step under an answer, else any advice of the plan
    const [found] = [own, all].flatMap((evidence) =>
      planCandidates(evidence, new Date())
        .filter((p) => p.key === key)
        .map((item) => ({ item, evidence }))
    );
    if (!found) {
      throw new HttpException(NOT_THERE, 404);
    }

    const { evidence } = found;
    const { key: _key, source: _source, ...action } = found.item;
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
