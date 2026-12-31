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
  HOOK_KINDS,
  HOOK_LENGTH,
  HOOK_RULES,
  HookKind,
  HookPostsDto,
  HookTestDto,
} from '@post0/nestjs-libraries/dtos/tools/hook.test.dto';
import { IntegrationService } from '@post0/nestjs-libraries/database/prisma/integrations/integration.service';
import { PostsService } from '@post0/nestjs-libraries/database/prisma/posts/posts.service';
import { hook } from '@post0/nestjs-libraries/database/prisma/agent-run/agent-run.service';
import { IntegrationManager } from '@post0/nestjs-libraries/integrations/integration.manager';
import { AnalyticsData } from '@post0/nestjs-libraries/integrations/social/social.integrations.interface';
import { HookScoreRepository } from '@post0/nestjs-libraries/database/prisma/tools/hook.score.repository';
import { Post0AccessService } from '@post0/nestjs-libraries/database/prisma/post0/post0-access.service';
import { SubscriptionService } from '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service';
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

const PERIODS = {
  day: { format: 'YYYY-MM-DD', seconds: 24 * 3600 },
  month: { format: 'YYYY-MM', seconds: 31 * 24 * 3600 },
} as const;

// Free for the customer and not for us, so a workspace gets this many uses of
// each tool a UTC day or month
const TOOLS = {
  hookTest: {
    counter: 'hookTests',
    limit: 5,
    period: 'month',
    usedUp: 'You used all your free scores for this month.',
  },
  hookTestPro: {
    counter: 'hookTestsPro',
    limit: 10,
    period: 'day',
    usedUp: 'You used all your scores for today. Come back tomorrow.',
  },
  format: {
    counter: 'formatBreakdowns',
    limit: 5,
    period: 'day',
    usedUp: 'You used all your breakdowns for today. Come back tomorrow.',
  },
  rising: {
    counter: 'risingTopics',
    limit: 5,
    period: 'day',
    usedUp: 'You used all your topic searches for today. Come back tomorrow.',
  },
  ad: {
    counter: 'adScores',
    limit: 5,
    period: 'day',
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
export const VIEWS = /^views$/i;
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

// How long the kind that works is remembered for the next score
const LESSON_KEPT = 30 * 24 * 3600;

export const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
};

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

const perThousand = (shares: number, views: number) =>
  views ? (shares / views) * 1000 : 0;

export const total = (analytics: AnalyticsData[], label: RegExp) => {
  const found = analytics.find((metric) => label.test(metric.label));
  return found
    ? found.data.reduce((sum, point) => sum + (Number(point.total) || 0), 0)
    : undefined;
};

const score = (value: unknown) =>
  Math.min(100, Math.max(0, Math.round(Number(value) || 0)));

const text = (value: unknown, length: number) =>
  (typeof value === 'string' ? value : '').trim().slice(0, length);

type ReadPosts = {
  posts: {
    id: string;
    hook: string;
    publishDate: string;
    url: string;
    views: number;
    shares?: number;
  }[];
  // posts the platform gave no numbers for
  unread: number;
};

@Injectable()
export class ToolsService {
  constructor(
    private _openAi: OpenaiService,
    private _integrationService: IntegrationService,
    private _integrationManager: IntegrationManager,
    private _dataforseoService: DataforseoService,
    private _postsService: PostsService,
    private _hookScoreRepository: HookScoreRepository,
    private _post0AccessService: Post0AccessService,
    private _subscriptionService: SubscriptionService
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
    const { counter, period } = TOOLS[tool];
    return `${counter}:${org}:${dayjs.utc().format(PERIODS[period].format)}`;
  }

  private tries(tool: Tool, used: number) {
    const { limit } = TOOLS[tool];
    return { left: Math.max(0, limit - used), limit };
  }

  // The plan the customer sees. One that cannot be looked up counts as Free, so
  // an outage at the store never opens the paid part
  private async isPro(org: string) {
    try {
      if (this._post0AccessService.enabled()) {
        return await this._post0AccessService.hasActivePro(org);
      }
      return (
        (await this._post0AccessService.planTier(
          org,
          await this._subscriptionService.getSubscriptionByOrganizationId(org)
        )) !== 'FREE'
      );
    } catch (err) {
      console.error(`Could not read the plan of ${org}:`, err);
      return false;
    }
  }

  // Takes one of the uses left and runs the model. Only a use that got no
  // answer is given back: an answer was paid for, also one that was cut off
  // or held back, and a text can be written to make the answer useless
  private async use<T>(tool: Tool, org: string, ask: () => Promise<T>) {
    const key = this.key(tool, org);
    const used = await ioRedis.incr(key);
    await ioRedis.expire(key, PERIODS[TOOLS[tool].period].seconds);
    if (used > TOOLS[tool].limit) {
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
    const pro = await this.isPro(org);
    const [hookTest, format, rising, ad] = await Promise.all(
      (
        [pro ? 'hookTestPro' : 'hookTest', 'format', 'rising', 'ad'] as const
      ).map(async (tool) =>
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
      hookTest: { ...hookTest, pro },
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
    const pro = await this.isPro(org);
    const { answer, tries } = await this.use(
      pro ? 'hookTestPro' : 'hookTest',
      org,
      () => this._openAi.scoreHook(line)
    );

    const stronger = (answer?.stronger || [])
      .map((version) => ({
        line: text(version.line, HOOK_LENGTH),
        score: score(version.score),
        kind: this.hookKind(version.kind),
      }))
      .filter((version) => version.line)
      .sort((a, b) => b.score - a.score)
      .slice(0, STRONGER_VERSIONS);
    if (!answer?.reason || !stronger.length) {
      throw generationError(new Error('The hook test came back incomplete'));
    }

    // every line is kept, the writer can post any of them
    const [own, ...versions] = await this._hookScoreRepository.create(org, [
      { line, score: score(answer.score), kind: this.hookKind(answer.kind) },
      ...stronger,
    ]);
    const works = pro ? await ioRedis.hvals(`hookLessons:${org}`) : [];
    return {
      id: own.id,
      line: own.line,
      score: own.score,
      reason: answer.reason.slice(0, 500),
      stronger: versions.map(({ kind, ...version }) => ({
        ...version,
        // this kind of line got a channel more views before
        works: works.includes(kind),
      })),
      pro,
      ...tries,
    };
  }

  private hookKind(value: unknown): HookKind {
    return HOOK_KINDS.find((kind) => kind === value) || 'statement';
  }

  // Remembers which posts were made with a scored line
  async linkHook(org: string, id: string, body: HookPostsDto) {
    this.assertEnabled();
    if (!(await this._hookScoreRepository.link(org, id, body.posts))) {
      throw new HttpException('This score is gone', 404);
    }
    return { linked: true };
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

  // The settled posts of a channel with their live numbers, newest first. They
  // are kept in Redis for a short while, never in the database.
  private async readPosts(
    org: Organization,
    integration: string,
    settledDays: number
  ) {
    const channel = await this._integrationService.getIntegrationById(
      org.id,
      integration
    );
    if (!channel || !this.canGrade(channel)) {
      throw new HttpException('This channel cannot be read', 404);
    }

    const kept = `channelPosts:${org.id}:${channel.id}:${settledDays}`;
    const known = await ioRedis.get(kept);
    if (known) {
      return JSON.parse(known) as ReadPosts;
    }

    const published = await this._postsService.getPublishedPosts(
      org.id,
      channel.id,
      dayjs.utc().subtract(NEXT_DAYS, 'day').toDate(),
      dayjs.utc().subtract(settledDays, 'day').toDate(),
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
            publishDate: publishDate.toISOString(),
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

    const read: ReadPosts = { posts, unread: published.length - posts.length };
    await ioRedis.set(kept, JSON.stringify(read), 'EX', NEXT_KEPT);
    return read;
  }

  // Marks each post of a channel: repeat it, give it a new hook, or stop
  async whatNext(org: Organization, body: GradeAccountDto) {
    this.assertEnabled();
    const { posts, unread } = await this.readPosts(
      org,
      body.integration,
      SETTLED_DAYS
    );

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

    return {
      usual: { views: Math.round(usualViews), shares: oneDecimal(usualShares) },
      // how many more posts it takes before any of them gets a mark
      missing: Math.max(0, POSTS_TO_JUDGE - posts.length),
      unread,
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
  }

  // The real views of the posts whose first line was scored, next to that
  // score. What there is to learn from them is for Pro
  async hookResults(org: Organization, body: GradeAccountDto) {
    this.assertEnabled();
    const { posts } = await this.readPosts(
      org,
      body.integration,
      HOOK_RULES.days
    );
    const [scores, waiting, pro] = await Promise.all([
      this._hookScoreRepository.getForPosts(
        org.id,
        posts.map(({ id }) => id),
        posts.map((post) => post.hook).filter(Boolean)
      ),
      this._hookScoreRepository.getWaiting(
        org.id,
        body.integration,
        dayjs.utc().subtract(HOOK_RULES.days, 'day').toDate()
      ),
      this.isPro(org.id),
    ]);

    const middle = median(posts.map(({ views }) => views));
    const usual =
      posts.length >= HOOK_RULES.postsForUsual && middle ? middle : null;
    const times = (views: number) => (usual ? oneDecimal(views / usual) : null);
    // a line that was copied into a post elsewhere counts as well. The newest
    // score comes first
    const scored = posts.flatMap(
      ({ id, hook: line, publishDate, url, views }) => {
        const found =
          scores.find((item) =>
            item.posts.some(({ postId }) => postId === id)
          ) ||
          scores.find(
            (item) =>
              item.line === line && dayjs(item.createdAt).isBefore(publishDate)
          );
        return found
          ? [
              {
                id,
                // the words in [brackets] were changed before it was posted
                line: found.line.includes('[') && line ? line : found.line,
                score: found.score,
                kind: found.kind,
                publishDate,
                url,
                views,
              },
            ]
          : [];
      }
    );

    return {
      usual: usual && Math.round(usual),
      posts: scored.map(({ kind: _kind, ...post }) => ({
        ...post,
        times: times(post.views),
      })),
      waiting: waiting.map(({ id, publishDate, hookScore }) => ({
        id,
        ...hookScore!.hookScore,
        readyAt: dayjs
          .utc(publishDate)
          .add(HOOK_RULES.days, 'day')
          .toISOString(),
      })),
      // null is a lesson that waits for Pro
      lessons: pro
        ? await this.learn(org.id, body.integration, scored, times)
        : null,
    };
  }

  private async learn(
    org: string,
    integration: string,
    posts: { kind: string; score: number; views: number }[],
    times: (views: number) => number | null
  ) {
    const missing = Math.max(0, HOOK_RULES.postsToLearn - posts.length);
    const group = (group: typeof posts) => {
      const views = median(group.map((post) => post.views));
      return {
        posts: group.length,
        views: Math.round(views),
        times: times(views),
      };
    };
    const kinds = missing
      ? []
      : HOOK_KINDS.map((kind) => ({
          kind,
          ...group(posts.filter((post) => post.kind === kind)),
        }))
          .filter((found) => found.posts)
          .sort((a, b) => b.views - a.views);
    const sure = kinds.filter(
      (found) => found.posts >= HOOK_RULES.postsOfAKind
    );
    const best =
      sure.find((found) => (found.times ?? 0) >= HOOK_RULES.works)?.kind ??
      null;
    const worst =
      sure.filter((found) => (found.times ?? 1) <= HOOK_RULES.fails).at(-1)
        ?.kind ?? null;
    if (!missing) {
      // each channel has its own lesson
      await ioRedis.hset(`hookLessons:${org}`, integration, best || '');
      await ioRedis.expire(`hookLessons:${org}`, LESSON_KEPT);
    }

    const high = group(
      posts.filter((post) => post.score >= HOOK_RULES.highScore)
    );
    const low = group(
      posts.filter((post) => post.score < HOOK_RULES.highScore)
    );
    return {
      missing,
      kinds,
      best,
      worst,
      // too few on one side says nothing about the scores
      scores:
        !missing && Math.min(high.posts, low.posts) >= HOOK_RULES.postsOfAKind
          ? { high, low }
          : null,
    };
  }
}
