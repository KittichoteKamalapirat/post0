import { Injectable } from '@nestjs/common';
import { Organization } from '@prisma/client';
import dayjs from 'dayjs';
import { maxBy, sumBy } from 'lodash';
import pLimit from 'p-limit';
import { IntegrationManager } from '@post0/nestjs-libraries/integrations/integration.manager';
import { IntegrationService } from '@post0/nestjs-libraries/database/prisma/integrations/integration.service';
import {
  isDaytime,
  localTime,
  MilestonesService,
} from '@post0/nestjs-libraries/database/prisma/milestones/milestones.service';
import { NotificationService } from '@post0/nestjs-libraries/database/prisma/notifications/notification.service';
import { PostsService } from '@post0/nestjs-libraries/database/prisma/posts/posts.service';
import { median } from '@post0/nestjs-libraries/database/prisma/tools/tools.service';
import { WeeklyResultRepository } from '@post0/nestjs-libraries/database/prisma/weekly-result/weekly-result.repository';

const WEEK = 7;
// What is usual for a channel comes from the weeks before this one
const USUAL_DAYS = 60;
const WEEK_POSTS = 100;
const OLDER_POSTS = 50;
// A few posts can never be read, deleted on the platform. With more missing the
// result waits, and only the last hour of the day takes what there is
const SHARE_TO_TELL = 0.9;
const LAST_HOUR = 20;
// With fewer older posts than this, "usual" means nothing yet
const POSTS_TO_JUDGE = 5;
// Fits the workflow's 30 minutes. The rest wait an hour, longest first
const PER_CYCLE = 100;
const WORKSPACES_AT_ONCE = 5;
const CHANNELS_AT_ONCE = 5;
const MONDAY = 1;

type Workspace = Awaited<
  ReturnType<WeeklyResultRepository['getWorkspaces']>
>[number];

export const isResultDue = (timeZone: string, now: Date) => {
  const { day, hour } = localTime(now, timeZone);
  return dayjs(day).day() === MONDAY && isDaytime(hour);
};

@Injectable()
export class WeeklyResultService {
  constructor(
    private _weeklyResultRepository: WeeklyResultRepository,
    private _integrationManager: IntegrationManager,
    private _integrationService: IntegrationService,
    private _milestonesService: MilestonesService,
    private _postsService: PostsService,
    private _notificationService: NotificationService
  ) {}

  static enabled() {
    return process.env.POST0_WEEKLY_RESULT_ENABLED === 'true';
  }

  async sendDueResults() {
    // the workflow keeps running after the switch is turned off
    if (!WeeklyResultService.enabled()) {
      return;
    }
    const now = new Date();
    const workspaces = await this._weeklyResultRepository.getWorkspaces(
      this._integrationManager.getViewMilestoneProviders(),
      dayjs(now).subtract(WEEK, 'day').toDate(),
      this.lastWeek(now)
    );
    const inTurn = pLimit(WORKSPACES_AT_ONCE);
    // for all workspaces together, one can have dozens of channels
    const channelInTurn = pLimit(CHANNELS_AT_ONCE);
    await Promise.all(
      workspaces
        .filter(({ users }) =>
          isResultDue(users[0]?.user.timezoneName || 'UTC', now)
        )
        .slice(0, PER_CYCLE)
        .map((workspace) =>
          inTurn(async () => {
            // one workspace failing never stops the rest
            try {
              await this.sendResult(workspace, now, channelInTurn);
            } catch (err) {
              console.error(`Weekly result of ${workspace.id}:`, err);
            }
          })
        )
    );
  }

  // A result sent late last Monday must not hold back an early one today
  private lastWeek(now: Date) {
    return dayjs(now)
      .subtract(WEEK - 1, 'day')
      .toDate();
  }

  private async sendResult(
    { id: org, Integration, users }: Workspace,
    now: Date,
    inTurn: ReturnType<typeof pLimit>
  ) {
    const channels = await Promise.all(
      Integration.map(({ id }) => inTurn(() => this.readChannel(org, id, now)))
    );
    const posts = channels.flatMap(({ read }) => read);
    const { hour } = localTime(now, users[0]?.user.timezoneName || 'UTC');
    // too little could be read, so the next hour tries again
    if (
      !posts.length ||
      (posts.length < sumBy(channels, 'published') * SHARE_TO_TELL &&
        hour < LAST_HOUR)
    ) {
      return;
    }

    // the post that did best for its own channel. When none reached its usual and
    // some channel has no usual yet, nobody can say that, so the most watched
    const beat = maxBy(
      posts.filter(({ times }) => times !== undefined),
      'times'
    );
    const isJudged =
      !!beat &&
      (beat.times! >= 1 || posts.every(({ times }) => times !== undefined));
    const best = isJudged ? beat : maxBy(posts, 'views')!;
    const email = await this._postsService.weeklyResultEmail(org, best.id, {
      posts: posts.length,
      total: sumBy(posts, 'views'),
      views: best.views,
      usual: isJudged ? best.usual : undefined,
    });
    if (
      email &&
      (await this._weeklyResultRepository.claim(org, this.lastWeek(now), now))
    ) {
      await this._notificationService.sendWeeklyResultEmails(
        org,
        email.subject,
        email.html
      );
    }
  }

  // This week's posts of a channel, each next to the usual views of the channel
  private async readChannel(org: string, channel: string, now: Date) {
    // the channel is asked before its posts, so that a token that ran out is
    // renewed once and not once for every post
    await this._integrationService
      .checkAnalytics({ id: org } as Organization, channel, String(WEEK))
      .catch((): never[] => []);
    const weekAgo = dayjs(now).subtract(WEEK, 'day').toDate();
    const published = await this._postsService.getPublishedPosts(
      org,
      channel,
      weekAgo,
      now,
      WEEK_POSTS
    );
    if (!published.length) {
      return { published: 0, read: [] };
    }
    const recent = await this._milestonesService.readViews(org, published);
    const older = await this._milestonesService.readViews(
      org,
      await this._postsService.getPublishedPosts(
        org,
        channel,
        dayjs(now).subtract(USUAL_DAYS, 'day').toDate(),
        dayjs(weekAgo).subtract(1, 'millisecond').toDate(),
        OLDER_POSTS
      )
    );
    const middle = Math.round(median(older.map(({ views }) => views)));
    const usual =
      older.length >= POSTS_TO_JUDGE && middle > 0 ? middle : undefined;
    return {
      published: published.length,
      read: recent.map(({ id, views }) => ({
        id,
        views,
        usual,
        times: usual && views / usual,
      })),
    };
  }
}
