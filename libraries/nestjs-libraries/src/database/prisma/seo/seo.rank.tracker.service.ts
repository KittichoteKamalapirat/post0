import { HttpException, Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import { max } from 'lodash';
import {
  SeoRepository,
  SeoSweptRankTracker,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.repository';
import {
  eachInSweep,
  SeoService,
  tellWorkspace,
  weekAfter,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { seoOrgs } from '@post0/nestjs-libraries/database/prisma/seo/seo.orgs';
import {
  SEO_LOOKUP_PRICES,
  SeoLookupService,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.lookup.service';
import { SeoWebsiteService } from '@post0/nestjs-libraries/database/prisma/seo/seo.website.service';
import { DataforseoService } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { NotificationService } from '@post0/nestjs-libraries/database/prisma/notifications/notification.service';
import { rankRows } from '@post0/nestjs-libraries/database/prisma/seo/seo.summary';
import {
  rankEmail,
  rankPausedEmail,
  RankWeek,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.email';
import {
  isPrintable,
  SEO_MARKETS,
  SEO_RANK_DEPTH,
  SeoMarket,
  SeoRank,
  SeoRankKeywordsDto,
  SeoRankTracking,
  StartSeoRankTrackerDto,
  UpdateSeoTrackerDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

const CANNOT_RUN = 'Weekly rank tracking cannot be started right now';
const BUSY = 'Something else is being started. Try again in a moment.';
const NOT_FOUND = 'Rank tracking not found';
// A cycle of the sweep runs these after the weekly AI checks, inside the same
// 900s activity. A tracker's keywords go at once and take up to 50s, so 2 rounds
// of 5 paused and due ones add under 180s to the 544s the AI checks can take
const PER_CYCLE = 10;
// a report costs an email at most
const REPORTS_PER_CYCLE = 40;
// a run sooner than this after a check would pay to learn nothing new
const MIN_DAYS_APART = 2;
// how long one that could not run gives up its place in the line
const RETRY_HOURS = 1;

const weeklyCredits = ({ keywords }: { keywords: string[] }) =>
  keywords.length * SEO_LOOKUP_PRICES.ranks;

type Stored = NonNullable<Awaited<ReturnType<SeoRepository['getRankTracker']>>>;

// a check that failed has no results, every keyword it asked about failed
const ranksOf = ({ input, result }: Stored['lookups'][number]): SeoRank[] =>
  result
    ? JSON.parse(result)
    : (JSON.parse(input).keywords as string[]).map((keyword) => ({
        keyword,
        status: 'failed',
      }));

export const toTracking = ({
  lookups,
  market,
  nextRunAt,
  ...tracker
}: Stored): SeoRankTracking => ({
  ...tracker,
  market: market as SeoMarket,
  nextRunAt: nextRunAt.toISOString(),
  weeklyCredits: weeklyCredits(tracker),
  latest: lookups[0]
    ? {
        lookupId: lookups[0].id,
        status: lookups[0].status,
        date: lookups[0].createdAt.toISOString(),
      }
    : null,
  // the newest were read, they are compared oldest first
  rows: rankRows(
    tracker.keywords,
    [...lookups]
      .reverse()
      .map((p) => ({ date: p.createdAt, ranks: ranksOf(p) }))
  ),
});

// what the emails say about it
const toWeek = (tracker: Stored): RankWeek => {
  const tracking = toTracking(tracker);
  return {
    ...tracking,
    place: SEO_MARKETS[tracking.market].label,
    depth: SEO_RANK_DEPTH,
  };
};

// Weekly rank tracking: the keywords of a rank check, checked again every 7 days
// by the sweep. Each run is a rank check like any other
@Injectable()
export class SeoRankTrackerService {
  constructor(
    private _seoRepository: SeoRepository,
    private _seoService: SeoService,
    private _seoLookupService: SeoLookupService,
    private _dataforseoService: DataforseoService,
    private _notificationService: NotificationService,
    private _seoWebsiteService: SeoWebsiteService
  ) {}

  async get(org: string) {
    this._seoService.assertEnabled(org);
    // before the history, where a run that was cut off shows as failed
    await this._seoService.closeCutOffLookups(org);
    const tracker = await this._seoRepository.getRankTracker(org);
    return { tracker: tracker ? toTracking(tracker) : null };
  }

  // A newer check of the same site and country keeps the history. Any other
  // check replaces what was tracked
  async start(org: string, { lookupId }: StartSeoRankTrackerDto) {
    this._seoService.assertEnabled(org);
    if (!this._dataforseoService.enabled()) {
      throw new HttpException(CANNOT_RUN, 503);
    }

    // two starts at the same moment would both find nothing tracked
    return this._seoService.withStartLock(org, BUSY, async () => {
      const lookup = await this._seoRepository.getLookup(org, lookupId);
      if (!lookup || lookup.kind !== 'ranks') {
        throw new HttpException('Rank check not found', 404);
      }
      if (lookup.status !== 'done') {
        throw new HttpException(
          'Only a finished check can be tracked every week',
          400
        );
      }

      const { domain, keywords, market } = JSON.parse(lookup.input);
      // a check stored before its keywords were held to this
      if (!keywords.every(isPrintable)) {
        throw new HttpException(
          'Take the hidden characters out of the keywords and check them again',
          400
        );
      }
      const tracker = await this._seoRepository.getRankTracker(org);
      // an older check tracked instead must not bring the next paid run forward
      const last = max([lookup.createdAt, tracker?.lookups[0]?.createdAt]);
      const data = { keywords, nextRunAt: await this.firstRun(org, last!) };
      if (tracker?.domain === domain && tracker?.market === market) {
        const { count } = await this._seoRepository.retrackRankTracker(
          org,
          tracker!.id,
          data,
          lookup.id
        );
        // none when it was stopped meanwhile, then it is tracked anew
        if (count) {
          return { id: tracker!.id };
        }
      }

      return this._seoRepository.createRankTracker(
        org,
        { domain, market, ...data },
        lookup.id
      );
    });
  }

  // With a weekly AI check on, an hour before one of its runs, so that both
  // results come in one email
  private async firstRun(org: string, last: Date) {
    const ai = await this._seoRepository.getTracker(org);
    if (!ai?.emailEnabled || ai.pausedReason) {
      return weekAfter(last);
    }

    const soonest = dayjs(last).add(MIN_DAYS_APART, 'day');
    let run = dayjs(ai.nextRunAt).subtract(1, 'hour');
    while (run.isBefore(dayjs()) || run.isBefore(soonest)) {
      run = run.add(1, 'week');
    }
    return run.toDate();
  }

  private changed({ count }: { count: number }, id: string) {
    if (!count) {
      throw new HttpException(NOT_FOUND, 404);
    }
    return { id };
  }

  // what the next run checks, nothing is asked or charged now
  async setKeywords(org: string, id: string, { keywords }: SeoRankKeywordsDto) {
    this._seoService.assertEnabled(org);
    return this.changed(
      await this._seoRepository.updateRankTracker(org, id, { keywords }),
      id
    );
  }

  async setEmail(
    org: string,
    id: string,
    { emailEnabled }: UpdateSeoTrackerDto
  ) {
    this._seoService.assertEnabled(org);
    return this.changed(
      await this._seoRepository.updateRankTracker(org, id, { emailEnabled }),
      id
    );
  }

  async stop(org: string, id: string) {
    this._seoService.assertEnabled(org);
    return this.changed(await this._seoRepository.stopRankTracker(org, id), id);
  }

  private on() {
    return SeoService.enabled() && this._dataforseoService.enabled();
  }

  private async canPay(tracker: SeoSweptRankTracker) {
    const credits = await this._seoService.credits(tracker.organizationId);
    return { ...credits, enough: credits.left >= weeklyCredits(tracker) };
  }

  // A workspace is held to one live tracker in code only. An older one that got
  // through is stopped when the sweep comes to it
  private async superseded({ organizationId, id }: SeoSweptRankTracker) {
    const newest = await this._seoRepository.getRankTracker(organizationId);
    if (newest?.id === id) {
      return false;
    }
    await this._seoRepository.stopRankTracker(organizationId, id);
    return true;
  }

  // Written whatever happens, so one that cannot be checked goes to the back of
  // the line too
  private async recheck(tracker: SeoSweptRankTracker) {
    if (await this.superseded(tracker)) {
      return;
    }

    let pays = false;
    try {
      pays = (await this.canPay(tracker)).enough;
    } finally {
      await this._seoRepository.setRankTrackerPause(
        tracker.organizationId,
        tracker.id,
        pays ? null : 'credits'
      );
    }
  }

  // Every write asks that the run is still due, so a cycle that is tried again,
  // or two at once, check and charge it once
  private async run(tracker: SeoSweptRankTracker) {
    if (await this.superseded(tracker)) {
      return;
    }

    const { organizationId, id, domain, keywords, nextRunAt } = tracker;
    // a pause leaves the run due, so it goes ahead once the credits are back
    const credits = await this.canPay(tracker);
    if (!credits.enough) {
      const { count } = await this._seoRepository.pauseRankTracker(
        organizationId,
        id,
        nextRunAt
      );
      // only the sweep that paused it says so
      if (count) {
        await tellWorkspace(
          this._notificationService,
          organizationId,
          tracker.emailEnabled,
          rankPausedEmail(
            { domain, weeklyCredits: weeklyCredits(tracker) },
            credits
          )
        );
      }
      return;
    }

    await this._seoLookupService.checkRanks(
      organizationId,
      { domain, keywords, market: tracker.market as SeoMarket },
      { trackerId: id, due: nextRunAt, next: weekAfter(), keywords }
    );
  }

  // One that could not run gives up its place for a while, or PER_CYCLE that
  // keep failing would be all that is ever tried. Written under the lock a run is
  // claimed under, so a sweep about to claim it still finds it due
  private postpone(tracker: SeoSweptRankTracker) {
    return this._seoService.withStartLock(tracker.organizationId, BUSY, () =>
      this._seoRepository.postponeRankTracker(
        tracker.organizationId,
        tracker.id,
        tracker.nextRunAt,
        dayjs().add(RETRY_HOURS, 'hour').toDate()
      )
    );
  }

  async startDueRuns() {
    if (!this.on()) {
      return;
    }

    // first, so that one that is due goes ahead in the same cycle
    await eachInSweep(
      'paused rank tracker',
      await this._seoRepository.getPausedRankTrackers(PER_CYCLE, seoOrgs()),
      (tracker) => this.recheck(tracker)
    );
    await eachInSweep(
      'rank tracker',
      await this._seoRepository.getDueRankTrackers(PER_CYCLE, seoOrgs()),
      (tracker) =>
        this.run(tracker).catch(async (err) => {
          // left due when the lock is taken, what failed is told either way
          await this.postpone(tracker).catch(() => undefined);
          throw err;
        })
    );
  }

  // Claimed before anything is sent, so a run is told about once however many
  // sweeps look at it, and one that fails to send is not tried again
  private async report(org: string, trackerId: string) {
    const { count } = await this._seoRepository.claimRankReport(org, trackerId);
    if (!count) {
      return;
    }

    const tracker = await this._seoRepository.getRankTracker(org);
    if (tracker?.id !== trackerId) {
      return;
    }

    const website = tracker.emailEnabled
      ? await this._seoWebsiteService.claimForEmail(org)
      : null;
    await tellWorkspace(
      this._notificationService,
      org,
      tracker.emailEnabled,
      rankEmail(toWeek(tracker), website)
    );
  }

  // A run cut off with its process has nobody to close it, and it is told about
  // only once it has ended
  async closeCutOffRuns() {
    if (!this.on()) {
      return;
    }

    const runs = await this._seoRepository.getRunningRankRuns(
      REPORTS_PER_CYCLE,
      seoOrgs()
    );
    await eachInSweep(
      'cut off rank run',
      runs.map(({ organizationId }) => ({ id: organizationId })),
      ({ id }) => this._seoService.closeCutOffLookups(id)
    );
  }

  // ended weekly runs that no weekly AI email is going to carry
  async reportRuns() {
    if (!this.on()) {
      return;
    }

    const runs = await this._seoRepository.getRankRunsToReport(
      REPORTS_PER_CYCLE,
      seoOrgs()
    );
    await eachInSweep(
      'rank report',
      runs.map((run) => ({ ...run, id: run.trackerId! })),
      ({ organizationId, id }) => this.report(organizationId, id)
    );
  }

  // The rank part of a weekly AI email, once for each run. That email goes
  // whatever happens here
  async claimForEmail(org: string) {
    try {
      const tracker = await this._seoRepository.getRankTracker(org);
      if (!tracker?.emailEnabled) {
        return null;
      }
      const { count } = await this._seoRepository.claimRankReport(
        org,
        tracker.id
      );
      return count ? toWeek(tracker) : null;
    } catch (err) {
      console.error(`SEO rank part of the weekly email of ${org}:`, err);
      return null;
    }
  }

  // whether a rank check for the weekly email is about to run. Like the claim,
  // it never stops the AI email
  async dueSoon(org: string) {
    try {
      const tracker = await this._seoRepository.getRankTracker(org);
      return (
        !!tracker &&
        tracker.emailEnabled &&
        !tracker.pausedReason &&
        dayjs(tracker.nextRunAt).isBefore(dayjs().add(1, 'hour'))
      );
    } catch (err) {
      console.error(`SEO rank tracking of ${org}:`, err);
      return false;
    }
  }
}
