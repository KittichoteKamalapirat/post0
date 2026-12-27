import { HttpException, Injectable } from '@nestjs/common';
import { Organization } from '@prisma/client';
import dayjs from 'dayjs';
import sharp from 'sharp';
import {
  ContentFilterFinishReasonError,
  LengthFinishReasonError,
} from 'openai/error';
import utc from 'dayjs/plugin/utc';
import { OpenaiService } from '@post0/nestjs-libraries/openai/openai.service';
import { generationError } from '@post0/nestjs-libraries/openai/generation.error';
import { ioRedis } from '@post0/nestjs-libraries/redis/redis.service';
import {
  HOOK_LENGTH,
  HookTestDto,
} from '@post0/nestjs-libraries/dtos/tools/hook.test.dto';
import { IntegrationService } from '@post0/nestjs-libraries/database/prisma/integrations/integration.service';
import { PostsService } from '@post0/nestjs-libraries/database/prisma/posts/posts.service';
import { hook } from '@post0/nestjs-libraries/database/prisma/agent-run/agent-run.service';
import { IntegrationManager } from '@post0/nestjs-libraries/integrations/integration.manager';
import { AnalyticsData } from '@post0/nestjs-libraries/integrations/social/social.integrations.interface';
import { GradeAccountDto } from '@post0/nestjs-libraries/dtos/tools/grade.account.dto';
import {
  DataforseoError,
  DataforseoService,
} from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { RisingTopicsDto } from '@post0/nestjs-libraries/dtos/tools/rising.topics.dto';
import {
  AD_FORMATS,
  AD_PART_POINTS,
  AD_PARTS,
} from '@post0/nestjs-libraries/dtos/tools/ad.score.dto';
import { FormatBreakdownDto } from '@post0/nestjs-libraries/dtos/tools/format.breakdown.dto';

dayjs.extend(utc);

// Free for the customer and not for us, so a workspace gets this many uses of
// each tool a UTC day
const TOOLS = {
  hookTest: {
    counter: 'hookTests',
    perDay: 10,
    usedUp: 'You used all your hook tests for today. Come back tomorrow.',
  },
  format: {
    counter: 'formatBreakdowns',
    perDay: 5,
    usedUp: 'You used all your breakdowns for today. Come back tomorrow.',
  },
  rising: {
    counter: 'risingTopics',
    perDay: 5,
    usedUp: 'You used all your topic searches for today. Come back tomorrow.',
  },
  ad: {
    counter: 'adScores',
    perDay: 5,
    usedUp: 'You used all your ad scores for today. Come back tomorrow.',
  },
} as const;
type Tool = keyof typeof TOOLS;

const STRONGER_VERSIONS = 3;
const MAX_BEATS = 6;
const LINE_LENGTH = 200;
const MAX_FIXES = 3;
// The longest side the model gets, enough to read small print
const AD_SIDE = 1536;
const AD_PIXELS = 50_000_000;

const MAX_TOPICS = 15;
// Google Trends calls a search that grew more than 5,000% a breakout
const BREAKOUT = 5000;
// Trends move by the day, and each search is paid for
const TOPICS_KEPT = 12 * 3600;

// Grade my account uses no model: a channel's own recent numbers are held
// against fixed steps. Each subject is how many viewers in a hundred did one
// thing, and `steps` are the lowest numbers for an A, B, C and D. The steps
// are Post0's rule of thumb, and the page says so.
const GRADES = ['A', 'B', 'C', 'D', 'F'] as const;
const SUBJECTS = [
  { key: 'likes', label: /^(recent )?likes$/i, steps: [5, 3, 1.5, 0.75] },
  {
    key: 'comments',
    label: /^(recent )?comments$/i,
    steps: [0.5, 0.25, 0.1, 0.05],
  },
  { key: 'shares', label: /^(recent )?shares$/i, steps: [1, 0.5, 0.25, 0.1] },
] as const;
const VIEWS = /^views$/i;
const SHARES = /^shares$/i;
// Fewer views than this say nothing yet
const VIEWS_TO_GRADE = 100;
const GRADE_DAYS = 30;

// What to post next uses no model either. A post is held against the usual
// numbers of its own channel, so a small channel gets answers too. All the
// numbers here are Post0's rule of thumb, and the page says so.
const NEXT_DAYS = 90;
const NEXT_POSTS = 30;
// A newer post is still collecting its views
const SETTLED_DAYS = 3;
// With fewer posts than this, "usual" means nothing yet
const POSTS_TO_JUDGE = 10;
const REPEAT = { timesUsual: 2, views: 1000 };
const STOP = { timesUsual: 0.5 };
// Each answer asks the platform about every post, so it is kept this long
const NEXT_KEPT = 15 * 60;
const NEW_HOOK = { timesUsual: 1.5, shares: 5 };

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
};

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

const perThousand = (shares: number, views: number) =>
  views ? (shares / views) * 1000 : 0;

const total = (analytics: AnalyticsData[], label: RegExp) => {
  const found = analytics.find((metric) => label.test(metric.label));
  return found
    ? found.data.reduce((sum, point) => sum + (Number(point.total) || 0), 0)
    : undefined;
};

const score = (value: unknown) =>
  Math.min(100, Math.max(0, Math.round(Number(value) || 0)));

const text = (value: unknown, length: number) =>
  (typeof value === 'string' ? value : '').trim().slice(0, length);

@Injectable()
export class ToolsService {
  constructor(
    private _openAi: OpenaiService,
    private _integrationService: IntegrationService,
    private _integrationManager: IntegrationManager,
    private _dataforseoService: DataforseoService,
    private _postsService: PostsService
  ) {}

  private canGrade(channel: {
    type: string;
    disabled: boolean;
    deletedAt: Date | null;
    providerIdentifier: string;
  }) {
    return (
      channel.type === 'social' &&
      !channel.disabled &&
      !channel.deletedAt &&
      !!this._integrationManager.getSocialIntegration(
        channel.providerIdentifier
      )?.gradeAccount
    );
  }

  private assertEnabled() {
    if (process.env.POST0_TOOLS_ENABLED !== 'true') {
      throw new HttpException('Not found', 404);
    }
  }

  private key(tool: Tool, org: string) {
    return `${TOOLS[tool].counter}:${org}:${dayjs.utc().format('YYYY-MM-DD')}`;
  }

  private tries(tool: Tool, used: number) {
    const { perDay } = TOOLS[tool];
    return { left: Math.max(0, perDay - used), limit: perDay };
  }

  // Takes one of today's uses and runs the model. Only a use that got no
  // answer is given back: an answer was paid for, also one that was cut off
  // or held back, and a text can be written to make the answer useless
  private async use<T>(tool: Tool, org: string, ask: () => Promise<T>) {
    const key = this.key(tool, org);
    const used = await ioRedis.incr(key);
    await ioRedis.expire(key, 24 * 3600);
    if (used > TOOLS[tool].perDay) {
      await ioRedis.decr(key);
      throw new HttpException(TOOLS[tool].usedUp, 429);
    }

    const answer = await ask().catch(async (err) => {
      if (
        !(err instanceof LengthFinishReasonError) &&
        !(err instanceof ContentFilterFinishReasonError)
      ) {
        await ioRedis.decr(key);
      }
      throw generationError(err);
    });
    return { answer, tries: this.tries(tool, used) };
  }

  async getTools(org: string) {
    this.assertEnabled();
    const [hookTest, format, rising, ad] = await Promise.all(
      (['hookTest', 'format', 'rising', 'ad'] as const).map(async (tool) =>
        this.tries(tool, Number(await ioRedis.get(this.key(tool, org))))
      )
    );
    const channels = (await this._integrationService.getIntegrationsList(org))
      .filter((channel) => this.canGrade(channel))
      .map(({ id, name, picture, providerIdentifier }) => ({
        id,
        name,
        picture,
        identifier: providerIdentifier,
      }));
    return {
      hookTest,
      format,
      // needs a DataForSEO account, which not every install has
      rising: this._dataforseoService.enabled() ? rising : null,
      ad,
      grade: {
        channels,
        platforms: this._integrationManager.getGradeAccountPlatforms(),
      },
    };
  }

  async testHook(org: string, body: HookTestDto) {
    this.assertEnabled();
    const line = body.line.trim();
    const { answer, tries } = await this.use('hookTest', org, () =>
      this._openAi.scoreHook(line)
    );

    const stronger = (answer?.stronger || [])
      .map((version) => ({
        line: text(version.line, HOOK_LENGTH),
        score: score(version.score),
      }))
      .filter((version) => version.line)
      .sort((a, b) => b.score - a.score)
      .slice(0, STRONGER_VERSIONS);
    if (!answer?.reason || !stronger.length) {
      throw generationError(new Error('The hook test came back incomplete'));
    }

    return {
      line,
      score: score(answer.score),
      reason: answer.reason.slice(0, 500),
      stronger,
      ...tries,
    };
  }

  async breakDownFormat(org: string, body: FormatBreakdownDto) {
    this.assertEnabled();
    const { answer, tries } = await this.use('format', org, () =>
      this._openAi.breakDownFormat(body.words.trim(), body.idea.trim())
    );

    const beats = (answer?.beats || [])
      .map((beat) => ({
        part: text(beat.part, 40),
        does: text(beat.does, LINE_LENGTH),
        line: text(beat.line, LINE_LENGTH),
      }))
      .filter((beat) => beat.part && beat.does && beat.line)
      .slice(0, MAX_BEATS);
    const name = text(answer?.name, 60);
    if (!name || !answer?.why || beats.length < 2) {
      throw generationError(new Error('The breakdown came back incomplete'));
    }

    return { name, why: text(answer.why, 500), beats, ...tries };
  }

  async findRisingTopics(
    org: string,
    { niche, period, market }: RisingTopicsDto
  ) {
    this.assertEnabled();
    if (!this._dataforseoService.enabled()) {
      throw new HttpException('This cannot be run right now', 503);
    }

    // the same search gives everybody the same topics, and is free again
    const kept = `trends:youtube:${period}:${
      market || 'world'
    }:${niche.toLowerCase()}`;
    const known = await ioRedis.get(kept);
    if (known) {
      const used = Number(await ioRedis.get(this.key('rising', org)));
      return {
        niche,
        period,
        ...JSON.parse(known),
        ...this.tries('rising', used),
      };
    }

    const failed = new HttpException(
      'Could not read the trends right now. Try again in a moment.',
      424
    );
    const { answer, tries } = await this.use('rising', org, () =>
      this._dataforseoService
        .youtubeTrends(niche, period, market)
        .catch((err) => {
          console.error('Rising topics failed:', err);
          // a call that was billed, or got no answer and may have been, counts
          if (err instanceof DataforseoError && (err.cost > 0 || !err.code)) {
            return null;
          }
          throw failed;
        })
    );
    if (!answer) {
      throw failed;
    }

    const isNiche = (query: string) =>
      query.toLowerCase() === niche.toLowerCase();
    const rising = answer.rising
      .filter(({ query }) => !isNiche(query))
      .sort((a, b) => b.growth - a.growth)
      .slice(0, MAX_TOPICS)
      .map(({ query, growth }) => ({
        query,
        growth,
        breakout: growth > BREAKOUT,
      }));
    const topics = {
      rising,
      popular: answer.top
        .filter(
          (query) => !isNiche(query) && !rising.some((p) => p.query === query)
        )
        .slice(0, MAX_TOPICS),
    };
    await ioRedis.set(kept, JSON.stringify(topics), 'EX', TOPICS_KEPT);
    return { niche, period, ...topics, ...tries };
  }

  // Made small enough to send, and without what the camera wrote in the file
  // (a place, a name)
  private async readAd(picture?: Buffer) {
    try {
      const image = sharp(picture, { limitInputPixels: AD_PIXELS });
      const { format } = await image.metadata();
      if (!['jpeg', 'png', 'webp'].includes(format)) {
        throw new Error(`An ad cannot be a ${format}`);
      }
      const jpeg = await image
        .rotate()
        .resize(AD_SIDE, AD_SIDE, { fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: 85 })
        .toBuffer();
      return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
    } catch {
      throw new HttpException(
        'We could not read this picture. Use a JPG, PNG or WebP file.',
        400
      );
    }
  }

  // The picture is never stored. It is read after the limit is checked, a file
  // we cannot read gives the use back
  async scoreAd(org: string, picture?: Buffer) {
    this.assertEnabled();
    const { answer, tries } = await this.use('ad', org, async () =>
      this._openAi.scoreAd(await this.readAd(picture))
    );

    const parts = AD_PARTS.map((key) => ({
      key,
      points: Math.min(AD_PART_POINTS, score(answer?.[key]?.points)),
      note: text(answer?.[key]?.note, 300),
    }));
    const fixes = (answer?.fixes || [])
      .map((fix) => ({
        part: AD_PARTS.find((key) => key === fix?.part),
        title: text(fix?.title, 100),
        text: text(fix?.text, 300),
      }))
      .filter((fix) => fix.part && fix.title && fix.text)
      .slice(0, MAX_FIXES);
    const verdict = text(answer?.verdict, 200);
    if (parts.some(({ note }) => !note) || !fixes.length || !verdict) {
      throw generationError(new Error('The ad score came back incomplete'));
    }

    return {
      score: parts.reduce((sum, { points }) => sum + points, 0),
      format: AD_FORMATS.find((name) => name === answer.format) || 'other',
      parts,
      verdict,
      fixes,
      ...tries,
    };
  }

  async gradeAccount(org: Organization, body: GradeAccountDto) {
    this.assertEnabled();
    const channel = await this._integrationService.getIntegrationById(
      org.id,
      body.integration
    );
    if (!channel || !this.canGrade(channel)) {
      throw new HttpException('This channel cannot be graded', 404);
    }

    const analytics = await this._integrationService.checkAnalytics(
      org,
      channel.id,
      String(GRADE_DAYS)
    );
    // no numbers at all is a platform that did not answer, not a quiet channel
    if (!analytics.length) {
      throw new HttpException(
        'Could not read this channel. Try again later, or reconnect it.',
        424
      );
    }
    const views = total(analytics, VIEWS) || 0;
    const subjects =
      views < VIEWS_TO_GRADE
        ? []
        : SUBJECTS.flatMap(({ key, label, steps }) => {
            const count = total(analytics, label);
            if (count === undefined) {
              return [];
            }
            const per100 = (count / views) * 100;
            const step = steps.findIndex((lowest) => per100 >= lowest);
            return [
              {
                key,
                per100: Math.round(per100 * 100) / 100,
                grade: GRADES.at(step)!,
              },
            ];
          });

    return {
      views,
      subjects,
      // the middle of the subjects, null when there is too little to grade
      grade: subjects.length
        ? GRADES[
            Math.round(
              subjects.reduce(
                (sum, subject) => sum + GRADES.indexOf(subject.grade),
                0
              ) / subjects.length
            )
          ]
        : null,
    };
  }

  // Marks each post of a channel: repeat it, give it a new hook, or stop.
  // The numbers are kept in Redis for a short while, never in the database.
  async whatNext(org: Organization, body: GradeAccountDto) {
    this.assertEnabled();
    const channel = await this._integrationService.getIntegrationById(
      org.id,
      body.integration
    );
    if (!channel || !this.canGrade(channel)) {
      throw new HttpException('This channel cannot be read', 404);
    }

    const kept = `whatNext:${org.id}:${channel.id}`;
    const known = await ioRedis.get(kept);
    if (known) {
      return JSON.parse(known);
    }

    const published = await this._postsService.getPublishedPosts(
      org.id,
      channel.id,
      dayjs.utc().subtract(NEXT_DAYS, 'day').toDate(),
      dayjs.utc().subtract(SETTLED_DAYS, 'day').toDate(),
      NEXT_POSTS
    );
    // the channel is asked before its posts, so that a token that ran out is
    // renewed once and not once for every post
    if (published.length) {
      await this._integrationService
        .checkAnalytics(org, channel.id, '7')
        .catch(() => []);
    }
    const posts = (
      await Promise.all(
        published.map(async ({ id, content, publishDate, releaseURL }) => {
          const analytics = await this._postsService
            .checkPostAnalytics(org.id, id, NEXT_DAYS)
            .catch(() => []);
          const numbers = Array.isArray(analytics) ? analytics : [];
          return {
            id,
            hook: hook(content),
            publishDate,
            url: releaseURL!,
            views: total(numbers, VIEWS),
            shares: total(numbers, SHARES),
          };
        })
      )
    ).flatMap(({ views, ...post }) =>
      views === undefined ? [] : [{ ...post, views }]
    );
    if (published.length && !posts.length) {
      throw new HttpException(
        'Could not read the posts of this channel. Try again later, or reconnect it.',
        424
      );
    }

    const usualViews = median(posts.map(({ views }) => views));
    // all shares over all views: the middle post of a small channel has none
    const shared = posts.filter(({ shares }) => shares !== undefined);
    const usualShares = perThousand(
      shared.reduce((sum, { shares }) => sum + shares!, 0),
      shared.reduce((sum, { views }) => sum + views, 0)
    );
    const enough = posts.length >= POSTS_TO_JUDGE;

    const mark = (views: number, shares?: number) => {
      if (views >= REPEAT.views && views >= usualViews * REPEAT.timesUsual) {
        return 'repeat' as const;
      }
      if (shares === undefined || views >= usualViews) {
        return null;
      }
      const rate = perThousand(shares, views);
      if (
        shares >= NEW_HOOK.shares &&
        rate >= usualShares * NEW_HOOK.timesUsual
      ) {
        return 'newHook' as const;
      }
      return views <= usualViews * STOP.timesUsual && rate <= usualShares
        ? ('stop' as const)
        : null;
    };

    const next = {
      usual: { views: Math.round(usualViews), shares: oneDecimal(usualShares) },
      // how many more posts it takes before any of them gets a mark
      missing: Math.max(0, POSTS_TO_JUDGE - posts.length),
      unread: published.length - posts.length,
      posts: posts
        .map(({ shares, ...post }) => ({
          ...post,
          shares:
            shares === undefined
              ? null
              : oneDecimal(perThousand(shares, post.views)),
          mark: enough ? mark(post.views, shares) : null,
        }))
        .sort((a, b) => b.views - a.views),
    };
    await ioRedis.set(kept, JSON.stringify(next), 'EX', NEXT_KEPT);
    return next;
  }
}
