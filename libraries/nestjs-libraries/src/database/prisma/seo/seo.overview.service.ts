import { Injectable } from '@nestjs/common';
import { SeoAuditRepository } from '@post0/nestjs-libraries/database/prisma/seo/seo.audit.repository';
import { SeoRepository } from '@post0/nestjs-libraries/database/prisma/seo/seo.repository';
import {
  SeoService,
  toTracker,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { toTracking } from '@post0/nestjs-libraries/database/prisma/seo/seo.rank.tracker.service';
import { SeoWebsiteService } from '@post0/nestjs-libraries/database/prisma/seo/seo.website.service';
import {
  changes,
  rankTrend,
  top10Changes,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.summary';
import {
  SeoMarket,
  SeoScorePoint,
  SeoTrends,
  SeoWebsiteBlock,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

type Tracker = Awaited<ReturnType<SeoRepository['getTracker']>>;
type RankTracker = Awaited<ReturnType<SeoRepository['getRankTracker']>>;
type Audits = Awaited<ReturnType<SeoAuditRepository['getAudits']>>;

// the country a website is looked up in when nothing says which
const DEFAULT_MARKET: SeoMarket = 'us';

const scored = (points: SeoScorePoint[]) => ({
  points,
  change: changes(points.map((p) => ({ date: p.date, value: p.score }))),
});

const aiBlock = (tracker: Tracker): SeoTrends['ai'] => ({
  brand: tracker?.brand ?? null,
  ...scored(
    (tracker ? toTracker(tracker).history : []).flatMap((run) =>
      run.score
        ? [{ date: run.createdAt.toISOString(), score: run.score.percent }]
        : []
    )
  ),
});

const rankBlock = (tracker: RankTracker): SeoTrends['ranks'] => {
  const rows = tracker ? toTracking(tracker).rows : [];
  return {
    domain: tracker?.domain ?? null,
    points: rankTrend(rows),
    rows,
    change: top10Changes(rows),
  };
};

const bare = (domain: string) => domain.replace(/^www\./, '');

// the latest audit's website, over the audits of it that have a score
const auditBlock = (audits: Audits): SeoTrends['audit'] => {
  const done = audits.filter((p) => p.status === 'done' && p.score !== null);
  const domain = done[0] ? bare(done[0].domain) : null;
  return {
    domain,
    ...scored(
      done
        .filter((p) => bare(p.domain) === domain)
        .reverse()
        .map((p) => ({
          date: p.createdAt.toISOString(),
          score: p.score as number,
        }))
    ),
  };
};

// Every trend of the SEO page in one read. It asks no provider and charges
// nothing
@Injectable()
export class SeoOverviewService {
  constructor(
    private _seoRepository: SeoRepository,
    private _seoAuditRepository: SeoAuditRepository,
    private _seoService: SeoService,
    private _seoWebsiteService: SeoWebsiteService
  ) {}

  // the website the workspace already uses elsewhere on the SEO page
  private async suggest(
    org: string,
    website: SeoWebsiteBlock,
    ai: Tracker,
    rank: RankTracker,
    audit: string | null
  ): Promise<SeoTrends['website']['suggested']> {
    if (website.site) {
      return website.site;
    }
    if (rank) {
      return { domain: rank.domain, market: rank.market as SeoMarket };
    }
    const domain =
      ai?.domain ??
      audit ??
      (await this._seoRepository.getChecks(org))[0]?.domain;
    return domain ? { domain: bare(domain), market: DEFAULT_MARKET } : null;
  }

  async get(org: string): Promise<SeoTrends> {
    this._seoService.assertEnabled();
    // before the history and the balance, where a cut off run shows as failed
    await this._seoService.closeCutOffLookups(org);
    const [credits, tracker, rankTracker, website, audits] = await Promise.all([
      this._seoService.balance(org),
      this._seoRepository.getTracker(org),
      this._seoRepository.getRankTracker(org),
      this._seoWebsiteService.get(org),
      this._seoAuditRepository.getAudits(org),
    ]);

    const ai = aiBlock(tracker);
    const ranks = rankBlock(rankTracker);
    const audit = auditBlock(audits);

    return {
      hasData: [ai, ranks, website, audit].some((p) => p.points.length),
      credits,
      ai,
      ranks,
      website: {
        ...website,
        suggested: await this.suggest(
          org,
          website,
          tracker,
          rankTracker,
          audit.domain
        ),
      },
      audit,
    };
  }
}
