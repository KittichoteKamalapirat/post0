import { Injectable } from '@nestjs/common';
import { SeoRepository } from '@post0/nestjs-libraries/database/prisma/seo/seo.repository';
import { SeoService } from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import {
  SEO_WEBSITE_PRICES,
  SeoLookupService,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.lookup.service';
import { DataforseoService } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { changes } from '@post0/nestjs-libraries/database/prisma/seo/seo.summary';
import {
  SeoMarket,
  SeoWebsiteBlock,
  LoadSeoWebsiteDto,
  SeoWebsitePoint,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

type Snapshot = Awaited<ReturnType<SeoRepository['getSiteSnapshots']>>[number];

const pointOf = ({ month, updatedAt, ...numbers }: Snapshot) => ({
  month: month.toISOString(),
  ...numbers,
});

const moved = (points: SeoWebsitePoint[], number: 'keywords' | 'visits') =>
  changes(points.map((p) => ({ date: p.month, value: p[number] })));

// The website a workspace follows on Google: its numbers, month by month, loaded
// for credits
@Injectable()
export class SeoWebsiteService {
  constructor(
    private _seoRepository: SeoRepository,
    private _seoService: SeoService,
    private _seoLookupService: SeoLookupService,
    private _dataforseoService: DataforseoService
  ) {}

  // the weekly AI check and rank tracking that are running
  private async trackers(org: string) {
    const [ai, rank] = await Promise.all([
      this._seoRepository.getTracker(org),
      this._seoRepository.getRankTracker(org),
    ]);
    return {
      ai: ai && !ai.pausedReason ? ai : null,
      rank: rank && !rank.pausedReason ? rank : null,
    };
  }

  // what is stored, nothing is asked of the provider or charged
  async get(org: string): Promise<SeoWebsiteBlock> {
    this._seoService.assertEnabled();
    const [site, { ai, rank }] = await Promise.all([
      this._seoRepository.getWebsite(org),
      this.trackers(org),
    ]);
    const snapshots = site
      ? await this._seoRepository.getSiteSnapshots(
          org,
          site.domain,
          site.market
        )
      : [];
    const points = snapshots.map(pointOf);

    return {
      site: site
        ? { domain: site.domain, market: site.market as SeoMarket }
        : null,
      points,
      change: {
        keywords: moved(points, 'keywords'),
        visits: moved(points, 'visits'),
      },
      updatedAt:
        snapshots[snapshots.length - 1]?.updatedAt.toISOString() ?? null,
      weekly: {
        on: !!site?.nextRunAt,
        available: !!(ai || rank),
        nextRunAt: site?.nextRunAt?.toISOString() ?? null,
        skipped: site?.skippedReason ?? null,
      },
      prices: SEO_WEBSITE_PRICES,
      enabled: this._dataforseoService.enabled(),
    };
  }

  // Charges. Only the customer's own press and the weekly update they turned on
  // come here
  async load(org: string, website: LoadSeoWebsiteDto) {
    this._seoService.assertEnabled();
    const stored = await this._seoRepository.getSiteSnapshots(
      org,
      website.domain,
      website.market
    );
    return this._seoLookupService.checkWebsite(org, website, !stored.length);
  }
}
