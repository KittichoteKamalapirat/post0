import { Injectable } from '@nestjs/common';
import { Organization } from '@prisma/client';
import dayjs from 'dayjs';
import { maxBy, partition, sortBy } from 'lodash';
import pLimit from 'p-limit';
import { IntegrationManager } from '@post0/nestjs-libraries/integrations/integration.manager';
import { IntegrationService } from '@post0/nestjs-libraries/database/prisma/integrations/integration.service';
import { MilestonesRepository } from '@post0/nestjs-libraries/database/prisma/milestones/milestones.repository';
import { NotificationService } from '@post0/nestjs-libraries/database/prisma/notifications/notification.service';
import { PostsService } from '@post0/nestjs-libraries/database/prisma/posts/posts.service';
import {
  median,
  total,
  VIEWS,
} from '@post0/nestjs-libraries/database/prisma/tools/tools.service';

const MARKS = [1_000_000, 100_000, 10_000, 1_000];
// An older post is left alone, few still grow
const RECENT_DAYS = 30;
// With fewer posts than this, "best" means nothing yet
const POSTS_TO_JUDGE = 5;
// How many of its newest posts a channel is judged by
const POSTS_COMPARED = 100;
// "Best" needs nearly all of them read. A few never can be, deleted on the
// platform
const SHARE_TO_JUDGE = 0.9;
// After a gap this long nobody can say that a post "just" passed a mark
const GAP_DAYS = 3;
const MORNING = 9;
const EVENING = 21;
// Fits the workflow's 30 minutes. The rest wait an hour, longest first
const PER_CYCLE = 150;
const CHANNELS_AT_ONCE = 5;
const POSTS_AT_ONCE = 5;

type Channel = Awaited<ReturnType<MilestonesRepository['getChannels']>>[number];
type Read = { id: string; publishDate: Date; views: number };

export const localTime = (date: Date, timeZone: string) => {
  const format = (zone: string) =>
    new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: zone,
    }).formatToParts(date);
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = format(timeZone);
  } catch (err) {
    parts = format('UTC');
  }
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return {
    day: `${part('year')}-${part('month')}-${part('day')}`,
    hour: Number(part('hour')),
  };
};

export const isDaytime = (hour: number) =>
  hour >= MORNING && hour < EVENING;

// Once a day, from 9 in the morning where the owner is and never at night. The
// first look at a channel sends nothing, so it can be at any time
export const isCheckDue = (
  checkedAt: Date | undefined,
  timeZone: string,
  now: Date
) => {
  if (!checkedAt) {
    return true;
  }
  const today = localTime(now, timeZone);
  const last = localTime(checkedAt, timeZone);
  return (
    isDaytime(today.hour) &&
    (last.day !== today.day || last.hour < MORNING)
  );
};

@Injectable()
export class MilestonesService {
  constructor(
    private _milestonesRepository: MilestonesRepository,
    private _integrationManager: IntegrationManager,
    private _integrationService: IntegrationService,
    private _postsService: PostsService,
    private _notificationService: NotificationService
  ) {}

  static enabled() {
    return process.env.POST0_MILESTONE_EMAILS_ENABLED === 'true';
  }

  async checkDueChannels() {
    // the workflow keeps running after the switch is turned off
    if (!MilestonesService.enabled()) {
      return;
    }
    const now = new Date();
    const channels = await this._milestonesRepository.getChannels(
      this._integrationManager.getViewMilestoneProviders(),
      dayjs(now).subtract(RECENT_DAYS, 'day').toDate()
    );
    const inTurn = pLimit(CHANNELS_AT_ONCE);
    await Promise.all(
      sortBy(
        channels,
        ({ milestoneCheck }) => milestoneCheck?.checkedAt.getTime() || 0
      )
        .filter(({ milestoneCheck, organization }) =>
          isCheckDue(
            milestoneCheck?.checkedAt,
            organization.users[0]?.user.timezoneName || 'UTC',
            now
          )
        )
        .slice(0, PER_CYCLE)
        .map((channel) =>
          inTurn(async () => {
            // one channel failing never stops the rest
            try {
              await this.checkChannel(channel, now);
            } catch (err) {
              console.error(`Milestones of channel ${channel.id}:`, err);
            }
          })
        )
    );
  }

  private async checkChannel(channel: Channel, now: Date) {
    const org = channel.organization.id;
    const checkedAt = channel.milestoneCheck?.checkedAt;
    const from = dayjs(now).subtract(RECENT_DAYS, 'day').toDate();
    // the channel is asked before its posts, so that a token that ran out is
    // renewed once and not once for every post
    await this._integrationService
      .checkAnalytics({ id: org } as Organization, channel.id, '7')
      .catch((): never[] => []);

    const published = await this._postsService.getPublishedPosts(
      org,
      channel.id,
      from,
      now,
      POSTS_COMPARED
    );
    const recent = await this.readViews(org, published);
    // nothing could be read, so the next hour tries again
    if (published.length && !recent.length) {
      return;
    }

    const seen = new Map(
      (
        await this._milestonesRepository.getMarks(recent.map(({ id }) => id))
      ).map(({ postId, mark }) => [postId, mark])
    );
    const isGap =
      !checkedAt ||
      dayjs(checkedAt).isBefore(dayjs(now).subtract(GAP_DAYS, 'day'));
    // A mark is only news on a post that was seen below it, or that is newer
    // than the last look
    const [news, old] = partition(
      recent.map((post) => ({
        ...post,
        mark: MARKS.find((step) => post.views >= step) || 0,
      })),
      ({ id, mark, publishDate }) =>
        !isGap &&
        mark > 0 &&
        (seen.has(id) ? mark > seen.get(id)! : publishDate > checkedAt)
    );
    for (const { id, mark } of old) {
      if (mark > (seen.get(id) ?? -1)) {
        await this._milestonesRepository.claimMark(id, mark);
      }
    }
    if (news.length) {
      await this.tellBest(org, channel.id, news, recent, now);
    }
    await this._milestonesRepository.saveCheck(channel.id, now);
  }

  private async tellBest(
    org: string,
    channel: string,
    news: (Read & { mark: number })[],
    recent: Read[],
    now: Date
  ) {
    // only now are the older posts worth asking about
    const newest = await this._postsService.getPublishedPosts(
      org,
      channel,
      new Date(0),
      now,
      POSTS_COMPARED
    );
    const read = new Set(recent.map(({ id }) => id));
    const posts = [
      ...recent,
      ...(await this.readViews(
        org,
        newest.filter(({ id }) => !read.has(id))
      )),
    ];
    // too little to judge by today, the marks are still news tomorrow
    if (posts.length < newest.length * SHARE_TO_JUDGE) {
      for (const { id } of news) {
        await this._milestonesRepository.claimMark(id, 0);
      }
      return;
    }

    const best = maxBy(posts, 'views')!;
    let winner: (typeof news)[number] | undefined;
    for (const post of news) {
      const claimed = await this._milestonesRepository.claimMark(
        post.id,
        post.mark
      );
      if (claimed && post.id === best.id) {
        winner = post;
      }
    }
    if (!winner || posts.length < POSTS_TO_JUDGE) {
      return;
    }

    const email = await this._postsService.milestoneEmail(org, winner.id, {
      mark: winner.mark,
      views: winner.views,
      usual: Math.round(
        median(
          posts.filter(({ id }) => id !== best.id).map(({ views }) => views)
        )
      ),
      ...(newest.length === POSTS_COMPARED ? { bestOf: POSTS_COMPARED } : {}),
    });
    if (email) {
      await this._notificationService.sendMilestoneEmails(
        org,
        email.subject,
        email.html
      );
    }
  }

  // The live views of each post, without the posts the platform gives none for.
  // They are never stored.
  async readViews(
    org: string,
    posts: { id: string; publishDate: Date }[]
  ) {
    const inTurn = pLimit(POSTS_AT_ONCE);
    const read = await Promise.all(
      posts.map(({ id, publishDate }) =>
        inTurn(async () => {
          const analytics = await this._postsService
            .checkPostAnalytics(org, id, RECENT_DAYS)
            .catch((): never[] => []);
          return {
            id,
            publishDate,
            views: Array.isArray(analytics)
              ? total(analytics, VIEWS)
              : undefined,
          };
        })
      )
    );
    return read.flatMap(({ views, ...post }): Read[] =>
      views === undefined ? [] : [{ ...post, views }]
    );
  }
}
