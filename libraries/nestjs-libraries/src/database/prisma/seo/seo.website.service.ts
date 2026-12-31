import { HttpException, Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import { omit, range } from 'lodash';
import { SeoRepository } from '@post0/nestjs-libraries/database/prisma/seo/seo.repository';
import {
  creditsFor,
  eachInSweep,
  SeoService,
  weekAfter,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { seoOrgs } from '@post0/nestjs-libraries/database/prisma/seo/seo.orgs';
import {
  NO_WEBSITE_NUMBERS,
  SEO_LOOKUP_PRICES,
  SEO_WEBSITE_PRICES,
  SeoLookupService,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.lookup.service';
import {
  DataforseoService,
  WEBSITE_MONTHS,
} from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { changes } from '@post0/nestjs-libraries/database/prisma/seo/seo.summary';
import { WebsiteWeek } from '@post0/nestjs-libraries/database/prisma/seo/seo.email';
import {
  SEO_MARKETS,
  SeoMarket,
  SeoWebsiteBlock,
  LoadSeoWebsiteDto,
  SeoWebsitePoint,
  UpdateSeoWebsiteDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

const NO_WEBSITE = 'Load your website numbers first';
const NO_TRACKER = 'Turn on a weekly AI check or rank tracking first';
const BUSY = 'Something else is being started. Try again in a moment.';
const HAVE_HISTORY =
  'You already have the past 12 months. Nothing was charged.';
// A cycle of the sweep runs these last, inside the same 900s activity. They go
// at once, at most two calls each one after the other, so a round adds under 45s
const PER_CYCLE = 5;
// how long one that could not run gives up its place in the line
const RETRY_HOURS = 1;
// long enough for a second tab or a page opened again to have asked
const RELOAD_MINUTES = 10;
const JUST_LOADED =
  'These numbers were loaded a few minutes ago. You were not charged again.';

// a stored website can name a market that is no longer offered
const marketName = (market: SeoMarket) => SEO_MARKETS[market]?.label ?? market;

type Due = Awaited<ReturnType<SeoRepository['getDueWebsites']>>[number];

type Snapshot = Awaited<ReturnType<SeoRepository['getSiteSnapshots']>>[number];

const pointOf = (snapshot: Snapshot) => ({
  ...omit(snapshot, 'updatedAt', 'historyAt'),
  month: snapshot.month.toISOString(),
});

const monthsBefore = (date: Date, back: number) =>
  Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - back, 1);

// Whether the past 12 months could still bring something: a month before this
// one that is not stored and that no history load asked about. This month comes
// with the cheap load
const missesHistory = (snapshots: Snapshot[]) => {
  const stored = new Set(snapshots.map((p) => p.month.getTime()));
  const now = new Date();
  return range(1, WEBSITE_MONTHS).some((back) => {
    const month = monthsBefore(now, back);
    return (
      !stored.has(month) &&
      !snapshots.some(
        ({ historyAt }) =>
          historyAt &&
          month <= historyAt.getTime() &&
          month >= monthsBefore(historyAt, WEBSITE_MONTHS - 1)
      )
    );
  });
};

const moved = (points: SeoWebsitePoint[], number: 'keywords' | 'visits') =>
  changes(points.map((p) => ({ date: p.month, value: p[number] })));

// The website a workspace follows on Google: its numbers, month by month, loaded
// for credits, and updated every week by the sweep once the customer turns that
// on
@Injectable()
export class SeoWebsiteService {
  constructor(
    private _seoRepository: SeoRepository,
    private _seoService: SeoService,
    private _seoLookupService: SeoLookupService,
    private _dataforseoService: DataforseoService
  ) {}

  private readTrackers(org: string) {
    return Promise.all([
      this._seoRepository.getTracker(org),
      this._seoRepository.getRankTracker(org),
    ]);
  }

  // the weekly AI check and rank tracking that are running
  private async trackers(org: string, read = this.readTrackers(org)) {
    const [ai, rank] = await read;
    return {
      ai: ai && !ai.pausedReason ? ai : null,
      rank: rank && !rank.pausedReason ? rank : null,
    };
  }

  // what is stored, nothing is asked of the provider or charged. A caller that
  // reads the trackers itself hands them over, as their history is not small
  async get(
    org: string,
    read?: ReturnType<SeoWebsiteService['readTrackers']>
  ): Promise<SeoWebsiteBlock> {
    this._seoService.assertEnabled(org);
    const [site, { ai, rank }] = await Promise.all([
      this._seoRepository.getWebsite(org),
      this.trackers(org, read),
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
        skippedAt: site?.skippedAt?.toISOString() ?? null,
      },
      prices: {
        load: SEO_WEBSITE_PRICES.load,
        history:
          site && missesHistory(snapshots) ? SEO_WEBSITE_PRICES.history : null,
      },
      enabled: this._dataforseoService.enabled(),
    };
  }

  // The website part of a weekly email, once for each weekly update. That email
  // goes whatever happens here
  async claimForEmail(org: string): Promise<WebsiteWeek | null> {
    try {
      const { count } = await this._seoRepository.claimWebsiteReport(org);
      const site = count ? await this._seoRepository.getWebsite(org) : null;
      if (!site) {
        return null;
      }
      const [latest, previous] = (
        await this._seoRepository.getSiteSnapshots(
          org,
          site.domain,
          site.market
        )
      ).reverse();
      return latest
        ? {
            domain: site.domain,
            place: marketName(site.market as SeoMarket),
            latest,
            previous: previous ?? null,
          }
        : null;
    } catch (err) {
      console.error(`SEO website part of the weekly email of ${org}:`, err);
      return null;
    }
  }

  // Charges. Only the customer's own press and the weekly update they turned on
  // load anything
  private async pressed(
    org: string,
    website: LoadSeoWebsiteDto,
    history: boolean,
    allowed?: () => Promise<boolean>
  ) {
    this._seoService.assertEnabled(org);
    const lookup = await this._seoLookupService.checkWebsite(
      org,
      website,
      history,
      undefined,
      allowed
    );
    // a website load has no result screen, so this answer says why it failed
    const ended =
      lookup && (await this._seoRepository.getLookup(org, lookup.id));
    if (ended?.status === 'failed') {
      throw new HttpException(ended.error!, 422);
    }
    return lookup;
  }

  // Another tab, or a page left and opened again, asks for what was just paid
  // for. Numbers whose list of searches did not come cost less and can be tried
  // again
  private async justLoaded(
    org: string,
    { domain, market }: LoadSeoWebsiteDto
  ) {
    const last = await this._seoRepository.getLastWebsiteLoad(org);
    return (
      !!last &&
      last.credits === SEO_WEBSITE_PRICES.load &&
      last.input === JSON.stringify({ domain, market, history: false }) &&
      dayjs().diff(last.createdAt, 'minute') < RELOAD_MINUTES
    );
  }

  // this month's numbers
  load(org: string, website: LoadSeoWebsiteDto) {
    return this.pressed(org, website, false, async () => {
      if (await this.justLoaded(org, website)) {
        throw new HttpException(JUST_LOADED, 429);
      }
      return true;
    });
  }

  // the past 12 months, refused when there is nothing left to bring
  loadHistory(org: string, website: LoadSeoWebsiteDto) {
    return this.pressed(org, website, true, async () => {
      const stored = await this._seoRepository.getSiteSnapshots(
        org,
        website.domain,
        website.market
      );
      if (!missesHistory(stored)) {
        throw new HttpException(HAVE_HISTORY, 400);
      }
      return true;
    });
  }

  async setWeekly(org: string, { weekly }: UpdateSeoWebsiteDto) {
    this._seoService.assertEnabled(org);
    const site = await this._seoRepository.getWebsite(org);
    if (!site) {
      throw new HttpException(NO_WEBSITE, 404);
    }
    if (!weekly) {
      await this._seoRepository.updateWebsite(org, {
        nextRunAt: null,
        skippedReason: null,
        skippedAt: null,
      });
      return { weekly };
    }

    const { ai, rank } = await this.trackers(org);
    if (!ai && !rank) {
      throw new HttpException(NO_TRACKER, 400);
    }
    if (!site.nextRunAt) {
      const stored = await this._seoRepository.getSiteSnapshots(
        org,
        site.domain,
        site.market
      );
      // a week after the numbers it has, so turning it on charges nothing now
      await this._seoRepository.updateWebsite(org, {
        nextRunAt: weekAfter(stored[stored.length - 1]?.updatedAt),
      });
    }
    return { weekly };
  }

  // Asked under the start lock. An update keeps enough for one more AI check and
  // one more rank check, and waits a week when the credits are not there for it
  private async spare(
    { organizationId, nextRunAt }: Due,
    { left }: { left: number }
  ) {
    const { ai, rank } = await this.trackers(organizationId);
    // both stopped or paused since the sweep listed it
    if (!ai && !rank) {
      return false;
    }
    const kept =
      (ai ? creditsFor(ai) : 0) +
      (rank ? rank.keywords.length * SEO_LOOKUP_PRICES.ranks : 0);
    if (left >= SEO_WEBSITE_PRICES.load + kept) {
      return true;
    }
    await this._seoRepository.postponeWebsiteRun(
      organizationId,
      nextRunAt!,
      weekAfter(),
      'credits'
    );
    return false;
  }

  // no other weekly check is paused for it
  private async update(due: Due) {
    const { organizationId, domain, market, nextRunAt } = due;
    const lookup = await this._seoLookupService.checkWebsite(
      organizationId,
      { domain, market: market as SeoMarket },
      false,
      { domain, market, due: nextRunAt!, next: weekAfter() },
      (balance) => this.spare(due, balance)
    );
    // nobody pressed it, so the card has to say that it brought nothing
    const ended =
      lookup &&
      (await this._seoRepository.getLookup(organizationId, lookup.id));
    if (ended?.status === 'failed') {
      await this._seoRepository.skipWebsite(
        organizationId,
        { domain, market },
        ended.error === NO_WEBSITE_NUMBERS ? 'no_numbers' : 'failed'
      );
    }
  }

  // Written under the lock a run is claimed under, so a sweep about to claim it
  // still finds it due
  private postpone({ organizationId, nextRunAt }: Due) {
    return this._seoService.withStartLock(organizationId, BUSY, () =>
      this._seoRepository.postponeWebsiteRun(
        organizationId,
        nextRunAt!,
        dayjs().add(RETRY_HOURS, 'hour').toDate()
      )
    );
  }

  async startDueRuns() {
    if (!SeoService.enabled() || !this._dataforseoService.enabled()) {
      return;
    }

    const due = await this._seoRepository.getDueWebsites(
      PER_CYCLE,
      seoOrgs()
    );
    await eachInSweep(
      'website update',
      due.map((site) => ({ ...site, id: site.organizationId })),
      (site) =>
        this.update(site).catch(async (err) => {
          // left due when the lock is taken, what failed is told either way
          await this.postpone(site).catch(() => undefined);
          throw err;
        })
    );
  }
}
