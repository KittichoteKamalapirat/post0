import { HttpException, Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import { uniq } from 'lodash';
import pLimit from 'p-limit';
import {
  SeoRepository,
  SeoSweptTracker,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.repository';
import {
  creditsFor,
  SeoService,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { DataforseoService } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import {
  SEO_TRACKED_QUESTIONS,
  SeoEngine,
  StartSeoTrackerDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

const CANNOT_RUN = 'Weekly checks cannot be started right now';
const BUSY = 'Something else is being started. Try again in a moment.';
const ALREADY = 'You already have a weekly check. Stop it first.';
const DAYS_BETWEEN_RUNS = 7;
// the most one cycle of the sweep takes on of each kind, the rest waits for the
// next. With every provider timing out, 8 rounds of 5 stay inside an activity:
// collect 8 x 38s = 304s, start 8 x (16s paused + 52s due) = 544s, of 900s each
const PER_CYCLE = 40;
const AT_ONCE = 5;

// 7 days after `from`, or after now when that has passed, so weeks the sweep
// missed are never made up
const weekAfter = (from?: Date) => {
  const next = dayjs(from).add(DAYS_BETWEEN_RUNS, 'day');
  return (
    next.isAfter(dayjs()) ? next : dayjs().add(DAYS_BETWEEN_RUNS, 'day')
  ).toDate();
};

// A weekly check: the questions of a check the customer ran, asked again every
// 7 days by the sweep. Each run is a check like any other
@Injectable()
export class SeoTrackerService {
  constructor(
    private _seoRepository: SeoRepository,
    private _seoService: SeoService,
    private _dataforseoService: DataforseoService
  ) {}

  async start(org: string, { checkId }: StartSeoTrackerDto) {
    this._seoService.assertEnabled();
    if (!this._dataforseoService.enabled()) {
      throw new HttpException(CANNOT_RUN, 503);
    }

    // two starts at the same moment would both find no weekly check
    return this._seoService.withStartLock(org, BUSY, async () => {
      const check = await this._seoRepository.getCheck(org, checkId);
      if (!check) {
        throw new HttpException('Check not found', 404);
      }
      if (check.status !== 'done') {
        throw new HttpException(
          'Only a finished check can be repeated every week',
          400
        );
      }
      if (await this._seoRepository.getTracker(org)) {
        throw new HttpException(ALREADY, 409);
      }

      return this._seoRepository.createTracker(
        org,
        {
          brand: check.brand,
          domain: check.domain,
          competitors: check.competitors,
          questions: uniq(check.answers.map((a) => a.question)).slice(
            0,
            SEO_TRACKED_QUESTIONS
          ),
          engines: uniq(check.answers.map((a) => a.engine)),
          nextRunAt: weekAfter(check.createdAt),
        },
        check.id
      );
    });
  }

  async stop(org: string, id: string) {
    this._seoService.assertEnabled();
    const { count } = await this._seoRepository.stopTracker(org, id);
    if (!count) {
      throw new HttpException('Weekly check not found', 404);
    }
    return { id };
  }

  private on() {
    return SeoService.enabled() && this._dataforseoService.enabled();
  }

  // one workspace failing never stops the rest of a cycle
  private async each<T extends { id: string }>(
    what: string,
    rows: T[],
    work: (row: T) => Promise<unknown>
  ) {
    const inTurn = pLimit(AT_ONCE);
    await Promise.all(
      rows.map((row) =>
        inTurn(async () => {
          try {
            await work(row);
          } catch (err) {
            console.error(`SEO ${what} ${row.id}:`, err);
          }
        })
      )
    );
  }

  // Nobody is reading a weekly run, so the sweep fetches its answers
  async collectRuns() {
    if (!this.on()) {
      return;
    }

    await this.each(
      'weekly run',
      await this._seoRepository.getRunningTrackerChecks(PER_CYCLE),
      (check) =>
        this._seoService.collect(check.organizationId, check, {
          askModel: 'all',
        })
    );
  }

  private async canPay(tracker: SeoSweptTracker) {
    const { left } = await this._seoService.credits(tracker.organizationId);
    return left >= creditsFor(tracker);
  }

  // Written whatever happens, so one that cannot be checked goes to the back of
  // the line too
  private async recheck(tracker: SeoSweptTracker) {
    let pays = false;
    try {
      pays = await this.canPay(tracker);
    } finally {
      await this._seoRepository.setTrackerPause(
        tracker.organizationId,
        tracker.id,
        pays ? null : 'credits'
      );
    }
  }

  // Every write asks that the run is still due, so a cycle that is tried again,
  // or two at once, start it once
  private async run(tracker: SeoSweptTracker) {
    // a pause leaves the run due, so it goes ahead once the credits are back
    if (!(await this.canPay(tracker))) {
      await this._seoRepository.pauseTracker(
        tracker.organizationId,
        tracker.id,
        tracker.nextRunAt
      );
      return;
    }

    await this._seoService.startRun(
      tracker.organizationId,
      {
        brand: tracker.brand,
        domain: tracker.domain,
        competitors: JSON.parse(tracker.competitors),
        questions: tracker.questions,
        engines: tracker.engines as SeoEngine[],
      },
      { trackerId: tracker.id, due: tracker.nextRunAt, next: weekAfter() }
    );
  }

  async startDueRuns() {
    if (!this.on()) {
      return;
    }

    // first, so that one that is due goes ahead in the same cycle
    await this.each(
      'paused tracker',
      await this._seoRepository.getPausedTrackers(PER_CYCLE),
      (tracker) => this.recheck(tracker)
    );
    await this.each(
      'tracker',
      await this._seoRepository.getDueTrackers(PER_CYCLE),
      (tracker) => this.run(tracker)
    );
  }
}
