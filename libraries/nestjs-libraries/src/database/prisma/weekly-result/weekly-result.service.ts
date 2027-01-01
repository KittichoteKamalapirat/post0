import { Injectable } from '@nestjs/common';
import { Organization } from '@prisma/client';
import dayjs from 'dayjs';
import { maxBy, partition, sumBy } from 'lodash';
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
const POSTS_READ = 50;
// With fewer older posts than this, "usual" means nothing yet
const POSTS_TO_JUDGE = 5;
// Fits the workflow's 30 minutes. The rest wait an hour, longest first
const PER_CYCLE = 100;
const WORKSPACES_AT_ONCE = 5;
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
              await this.sendResult(workspace, now);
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

  private async sendResult({ id: org, Integration }: Workspace, now: Date) {
    const channels = await Promise.all(
      Integration.map(({ id }) => this.readChannel(org, id, now))
    );
    const posts = channels.flat();
    // nothing could be read, so the next hour tries again
    if (!posts.length) {
      return;
    }

    // the post that beat its own channel by most, or else the most watched
    const best =
      maxBy(
        posts.filter(({ times }) => times !== undefined),
        'times'
      ) || maxBy(posts, 'views')!;
    const email = await this._postsService.weeklyResultEmail(org, best.id, {
      posts: posts.length,
      total: sumBy(posts, 'views'),
      views: best.views,
      usual: best.usual,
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
    const [recent, older] = partition(
      await this._milestonesService.readViews(
        org,
        await this._postsService.getPublishedPosts(
          org,
          channel,
          dayjs(now).subtract(USUAL_DAYS, 'day').toDate(),
          now,
          POSTS_READ
        )
      ),
      ({ publishDate }) => publishDate >= weekAgo
    );
    const middle = Math.round(median(older.map(({ views }) => views)));
    const usual =
      older.length >= POSTS_TO_JUDGE && middle > 0 ? middle : undefined;
    return recent.map(({ id, views }) => ({
      id,
      views,
      usual,
      times: usual && views / usual,
    }));
  }
}
