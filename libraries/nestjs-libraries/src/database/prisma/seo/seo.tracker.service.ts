import { HttpException, Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import { uniq } from 'lodash';
import {
  SeoRepository,
  SeoSweptTracker,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.repository';
import {
  creditsFor,
  eachInSweep,
  SeoService,
  tellWorkspace,
  weekAfter,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { seoOrgs } from '@post0/nestjs-libraries/database/prisma/seo/seo.orgs';
import { SeoRankTrackerService } from '@post0/nestjs-libraries/database/prisma/seo/seo.rank.tracker.service';
import { SeoWebsiteService } from '@post0/nestjs-libraries/database/prisma/seo/seo.website.service';
import { SeoStrengthService } from '@post0/nestjs-libraries/database/prisma/seo/seo.strength.service';
import { DataforseoService } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import {
  SEO_TRACKED_QUESTIONS,
  SeoEngine,
  StartSeoTrackerDto,
  UpdateSeoTrackerDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import {
  pausedEmail,
  weeklyEmail,
  WeekRun,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.email';
import { scoreOf } from '@post0/nestjs-libraries/database/prisma/seo/seo.summary';
import { NotificationService } from '@post0/nestjs-libraries/database/prisma/notifications/notification.service';

const CANNOT_RUN = 'Weekly checks cannot be started right now';
const BUSY = 'Something else is being started. Try again in a moment.';
const ALREADY = 'You already have a weekly check. Stop it first.';
// the most one cycle of the sweep takes on of each kind, the rest waits for the
// next. With every provider timing out, 8 rounds of 5 stay inside an activity:
// collect 8 x 38s + report 8 x 22s = 480s, start 8 x (16s paused + 52s due) =
// 544s, of 900s each. Rank checks, website updates and website strength start
// after them and add under 180s, 45s and 45s
const PER_CYCLE = 40;

type Run = NonNullable<
  Awaited<ReturnType<SeoRepository['getTracker']>>
>['checks'][number];

const weekRun = ({ id, status, createdAt, answers }: Run): WeekRun => ({
  checkId: id,
  failed: status === 'failed',
  createdAt,
  answers: answers.map(({ question, engine, status, brands, others }) => ({
    question,
    engine,
    status,
    brands: JSON.parse(brands || '[]'),
    others: others ? JSON.parse(others) : null,
  })),
});

// A weekly check: the questions of a check the customer ran, asked again every
// 7 days by the sweep. Each run is a check like any other
@Injectable()
export class SeoTrackerService {
  constructor(
    private _seoRepository: SeoRepository,
    private _seoService: SeoService,
    private _dataforseoService: DataforseoService,
    private _notificationService: NotificationService,
    private _seoRankTrackerService: SeoRankTrackerService,
    private _seoWebsiteService: SeoWebsiteService,
    private _seoStrengthService: SeoStrengthService
  ) {}

  async start(org: string, { checkId }: StartSeoTrackerDto) {
    this._seoService.assertEnabled(org);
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
    this._seoService.assertEnabled(org);
    const { count } = await this._seoRepository.stopTracker(org, id);
    if (!count) {
      throw new HttpException('Weekly check not found', 404);
    }
    return { id };
  }

  async setEmail(
    org: string,
    id: string,
    { emailEnabled }: UpdateSeoTrackerDto
  ) {
    this._seoService.assertEnabled(org);
    const { count } = await this._seoRepository.setTrackerEmail(
      org,
      id,
      emailEnabled
    );
    if (!count) {
      throw new HttpException('Weekly check not found', 404);
    }
    return { id };
  }

  private on() {
    return SeoService.enabled() && this._dataforseoService.enabled();
  }

  // Claimed before anything is sent, so a run is told about once however many
  // sweeps look at it, and one that fails to send is not tried again. A list
  // that a reader is making is worth the wait for the next sweep, and for an
  // hour so is a rank check about to run, for one email with both
  private async report({
    id,
    organizationId,
    trackerId,
    createdAt,
  }: {
    id: string;
    organizationId: string;
    trackerId: string | null;
    createdAt: Date;
  }) {
    // the list goes in the email only, and making it costs a model call
    const emailed = (await this._seoRepository.getTracker(organizationId))
      ?.emailEnabled;
    if (
      emailed &&
      dayjs(createdAt).isAfter(dayjs().subtract(1, 'hour')) &&
      (await this._seoRankTrackerService.dueSoon(organizationId))
    ) {
      return;
    }
    const { todos, making } = emailed
      ? await this._seoService.makeTodos(organizationId, id)
      : { todos: null, making: false };
    if (making) {
      return;
    }
    const { count } = await this._seoRepository.claimRunReport(
      organizationId,
      id
    );
    if (!count) {
      return;
    }

    const tracker = await this._seoRepository.getTracker(organizationId);
    if (tracker?.id !== trackerId) {
      return;
    }

    // newest first
    const at = tracker.checks.findIndex((check) => check.id === id);
    if (at < 0) {
      return;
    }
    const previous = tracker.checks
      .slice(at + 1)
      .map(weekRun)
      .find((run) =>
        scoreOf(
          run.answers.filter((a) => tracker.questions.includes(a.question))
        )
      );
    // the week of rank tracking goes in the same email, not in one of its own
    const rank = tracker.emailEnabled
      ? await this._seoRankTrackerService.claimForEmail(organizationId)
      : null;
    const website = tracker.emailEnabled
      ? await this._seoWebsiteService.claimForEmail(organizationId)
      : null;

    await tellWorkspace(
      this._notificationService,
      organizationId,
      tracker.emailEnabled,
      weeklyEmail(
        { ...weekRun(tracker.checks[at]), todos: todos || [] },
        previous || null,
        tracker,
        rank,
        website
      )
    );
  }

  // Nobody is reading a weekly run, so the sweep fetches its answers
  async collectRuns() {
    if (!this.on()) {
      return;
    }

    await eachInSweep(
      'weekly run',
      await this._seoRepository.getRunningTrackerChecks(
        PER_CYCLE,
        seoOrgs()
      ),
      (check) =>
        this._seoService.collect(check.organizationId, check, {
          askModel: 'all',
        })
    );
    // before any report, so a rank run closed here is told about with the rest
    await this._seoRankTrackerService.closeCutOffRuns();
    await eachInSweep(
      'weekly report',
      await this._seoRepository.getRunsToReport(PER_CYCLE, seoOrgs()),
      (run) => this.report(run)
    );
    // after the AI emails, which take their rank part with them
    await this._seoRankTrackerService.reportRuns();
  }

  private async canPay(tracker: SeoSweptTracker) {
    const credits = await this._seoService.credits(tracker.organizationId);
    return { ...credits, enough: credits.left >= creditsFor(tracker) };
  }

  // Written whatever happens, so one that cannot be checked goes to the back of
  // the line too
  private async recheck(tracker: SeoSweptTracker) {
    let pays = false;
    try {
      pays = (await this.canPay(tracker)).enough;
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
    const credits = await this.canPay(tracker);
    if (!credits.enough) {
      const { count } = await this._seoRepository.pauseTracker(
        tracker.organizationId,
        tracker.id,
        tracker.nextRunAt
      );
      // only the sweep that paused it says so
      if (count) {
        await tellWorkspace(
          this._notificationService,
          tracker.organizationId,
          tracker.emailEnabled,
          pausedEmail(
            { brand: tracker.brand, weeklyCredits: creditsFor(tracker) },
            credits
          )
        );
      }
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
    await this.startPaidRuns();
    // The sweep's activities never change, so it comes in here. Last, so that the
    // paid checks get the activity's time first. It is free and from another
    // provider, so it goes whether they can or not, and it never throws
    await this._seoStrengthService.startDueRuns();
  }

  private async startPaidRuns() {
    if (!this.on()) {
      return;
    }

    // first, so that one that is due goes ahead in the same cycle
    await eachInSweep(
      'paused tracker',
      await this._seoRepository.getPausedTrackers(PER_CYCLE, seoOrgs()),
      (tracker) => this.recheck(tracker)
    );
    await eachInSweep(
      'tracker',
      await this._seoRepository.getDueTrackers(PER_CYCLE, seoOrgs()),
      (tracker) => this.run(tracker)
    );
    // Rank checks are part of the same sweep, its activities never change.
    // After the AI checks, as both take the workspace's start lock
    await this._seoRankTrackerService.startDueRuns();
    // last, so that the checks have their credits first
    await this._seoWebsiteService.startDueRuns();
  }
}
