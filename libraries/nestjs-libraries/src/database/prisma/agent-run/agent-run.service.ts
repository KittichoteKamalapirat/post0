import { HttpException, Injectable } from '@nestjs/common';
import { Organization } from '@prisma/client';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { ioRedis } from '@post0/nestjs-libraries/redis/redis.service';
import { stripHtmlValidation } from '@post0/helpers/utils/strip.html.validation';
import { AgentRunRepository } from '@post0/nestjs-libraries/database/prisma/agent-run/agent-run.repository';
import { IntegrationService } from '@post0/nestjs-libraries/database/prisma/integrations/integration.service';
import { PostsService } from '@post0/nestjs-libraries/database/prisma/posts/posts.service';
import { IntegrationManager } from '@post0/nestjs-libraries/integrations/integration.manager';
import { AnalyticsData } from '@post0/nestjs-libraries/integrations/social/social.integrations.interface';
import {
  AGENT_RUN_DAYS,
  AgentNoteDto,
} from '@post0/nestjs-libraries/dtos/agent-run/agent.note.dto';

dayjs.extend(utc);

const VIEWS = /^views$/i;
const FOLLOWERS = /^followers$/i;
const HOOK_LENGTH = 90;
// Every visitor of the public page gets the same answer for this long, so the
// platforms are asked a few times an hour whatever the traffic. It is kept in
// Redis only: platform numbers never go into the database.
const FRESH_SECONDS = 15 * 60;
// While one visitor's request asks the platforms, the others get the answer
// before it. That answer is kept this long.
const KEPT_SECONDS = 60 * 60;
const LOADING_SECONDS = 60;
// The days whose channel numbers are asked for, enough to hold the last one
const FOLLOWER_DAYS = '7';

// The newest number of one metric, undefined when the platform has no such
// metric or sent no number
const latest = (analytics: AnalyticsData[], label: RegExp) => {
  const total = analytics
    .find((metric) => label.test(metric.label))
    ?.data.at(-1)?.total;
  const value = Number(total);
  return total === undefined || total === null || Number.isNaN(value)
    ? undefined
    : value;
};

// The first paragraph of a post, which is what a viewer reads first
export const hook = (content: string) => {
  const line =
    content
      .split(/<\/p>|<br\s*\/?>|\n/)
      .map((part) => stripHtmlValidation('none', part).trim())
      .find(Boolean) || '';
  return line.length > HOOK_LENGTH
    ? `${line.slice(0, HOOK_LENGTH - 1).trimEnd()}…`
    : line;
};

export interface AgentRun {
  account: string;
  platform: string;
  startDate: string;
  day: number;
  totalDays: number;
  followers?: number;
  views: number;
  postCount: number;
  notes: { day: number; text: string }[];
  // views are missing on a post whose platform did not answer
  posts: { day: number; hook: string; views?: number; url: string }[];
}

@Injectable()
export class AgentRunService {
  constructor(
    private _agentRunRepository: AgentRunRepository,
    private _integrationService: IntegrationService,
    private _postsService: PostsService,
    private _integrationManager: IntegrationManager
  ) {}

  private key(setup: { channel: string; start: dayjs.Dayjs }) {
    return `agent-run:${setup.channel}:${setup.start.format('YYYY-MM-DD')}`;
  }

  // The run is set on the server: which channel the AI runs and its first
  // day. Nothing set, or a first day that is no date: there is no run.
  private setup() {
    const channel = process.env.POST0_AGENT_CHANNEL_ID;
    const start = dayjs.utc(process.env.POST0_AGENT_START_DATE || '');
    if (
      process.env.POST0_AGENT_PAGE_ENABLED !== 'true' ||
      !channel ||
      !start.isValid()
    ) {
      return undefined;
    }
    return { channel, start: start.startOf('day') };
  }

  private dayOf(start: dayjs.Dayjs, date: dayjs.Dayjs | Date) {
    return dayjs.utc(date).startOf('day').diff(start, 'day') + 1;
  }

  // What the public page shows, null while no run is set up or its channel
  // is gone. The page then shows its sample.
  async getRun(): Promise<AgentRun | null> {
    if (process.env.POST0_AGENT_PAGE_ENABLED !== 'true') {
      throw new HttpException('Not found', 404);
    }
    const setup = this.setup();
    if (!setup) {
      return null;
    }

    const key = this.key(setup);
    const kept = async (): Promise<AgentRun | null> =>
      JSON.parse((await ioRedis.get(`${key}:kept`)) || 'null');
    if (await ioRedis.get(`${key}:fresh`)) {
      return kept();
    }
    // one request at a time asks the platforms
    if (
      !(await ioRedis.set(`${key}:loading`, '1', 'EX', LOADING_SECONDS, 'NX'))
    ) {
      return kept();
    }

    try {
      const run = await this.loadRun(setup);
      if (run) {
        await ioRedis.set(
          `${key}:kept`,
          JSON.stringify(run),
          'EX',
          KEPT_SECONDS
        );
        await ioRedis.set(`${key}:fresh`, '1', 'EX', FRESH_SECONDS);
      }
      return run;
    } finally {
      await ioRedis.del(`${key}:loading`);
    }
  }

  private async loadRun(setup: {
    channel: string;
    start: dayjs.Dayjs;
  }): Promise<AgentRun | null> {
    const channel = await this._agentRunRepository.getChannel(setup.channel);
    if (!channel) {
      return null;
    }

    // the channel is asked before its posts, so that a token that ran out is
    // renewed once and not once for every post
    const analytics = await this._integrationService
      .checkAnalytics(
        { id: channel.organizationId } as Organization,
        channel.id,
        FOLLOWER_DAYS
      )
      // a platform that does not answer costs the page one number, not itself
      .catch(() => [] as AnalyticsData[]);
    const [posts, notes] = await Promise.all([
      this._agentRunRepository.getPublishedPosts(
        channel.id,
        setup.start.toDate()
      ),
      this._agentRunRepository.getNotes(channel.id),
    ]);

    const withViews = await Promise.all(
      posts.map(async (post) => {
        const numbers = await this._postsService
          .checkPostAnalytics(channel.organizationId, post.id, AGENT_RUN_DAYS)
          .catch(() => []);
        return {
          day: this.dayOf(setup.start, post.publishDate),
          hook: hook(post.content),
          views: Array.isArray(numbers) ? latest(numbers, VIEWS) : undefined,
          url: post.releaseURL!,
        };
      })
    );
    return {
      account: channel.name,
      platform:
        this._integrationManager.getSocialIntegration(
          channel.providerIdentifier
        )?.name || channel.providerIdentifier,
      startDate: setup.start.format('YYYY-MM-DD'),
      // 0 before the first day, and it stops at the last one
      day: Math.min(
        AGENT_RUN_DAYS,
        Math.max(0, this.dayOf(setup.start, dayjs.utc()))
      ),
      totalDays: AGENT_RUN_DAYS,
      followers: latest(analytics, FOLLOWERS),
      views: withViews.reduce((sum, post) => sum + (post.views || 0), 0),
      postCount: withViews.length,
      notes,
      posts: withViews,
    };
  }

  // Only the workspace that owns the channel of the run writes its notes
  async saveNote(org: string, body: AgentNoteDto) {
    const setup = this.setup();
    const channel =
      setup && (await this._agentRunRepository.getChannel(setup.channel));
    if (!channel || channel.organizationId !== org) {
      throw new HttpException('Not found', 404);
    }

    const note = await this._agentRunRepository.saveNote(
      channel.id,
      body.day,
      body.text
    );
    await ioRedis.del(`${this.key(setup)}:fresh`);
    return note;
  }
}
