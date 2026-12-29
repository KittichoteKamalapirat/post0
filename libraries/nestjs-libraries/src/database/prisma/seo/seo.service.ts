import { HttpException, Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { uniqBy } from 'lodash';
import pLimit from 'p-limit';
import {
  SeoRepository,
  SeoRun,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.repository';
import { SubscriptionService } from '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import { Post0AccessService } from '@post0/nestjs-libraries/database/prisma/post0/post0-access.service';
import {
  Brand,
  BrandMatch,
  matchBrands,
  otherBrands,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.matching';
import {
  insights,
  scoreOf,
  summarize,
  tally,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.summary';
import {
  keepTodos,
  todoInput,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.todo';
import {
  AiCitation,
  DataforseoError,
  DataforseoService,
} from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { OpenaiService } from '@post0/nestjs-libraries/openai/openai.service';
import { generationError } from '@post0/nestjs-libraries/openai/generation.error';
import {
  SEO_ENGINES,
  SeoEngine,
  SeoTodos,
  StartSeoCheckDto,
  SuggestSeoQuestionsDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { ioRedis } from '@post0/nestjs-libraries/redis/redis.service';
import type { SeoEmail } from '@post0/nestjs-libraries/database/prisma/seo/seo.email';
import { seoOrgs } from '@post0/nestjs-libraries/database/prisma/seo/seo.orgs';
import type { NotificationService } from '@post0/nestjs-libraries/database/prisma/notifications/notification.service';

dayjs.extend(utc);

export const SEO_CREDITS_TYPE = 'seo_credits';
const DAYS_BETWEEN_RUNS = 7;
// how many workspaces the sweep works on at a time
const AT_ONCE = 5;
export const ANSWER_COST = 1;
// Proposed numbers, not yet agreed by Shane. Pro gets its credits every UTC
// calendar month, a free workspace only once
const PRO_CREDITS = 300;
const FREE_CREDITS = 30;
const MAX_CHECKS_PER_DAY = 20;
// a model that fails this often for one check is not asked about it again
const TODO_TRIES = 3;
// its one call gives up after 20 seconds
const TODO_LOCK_SECONDS = 30;
// Suggesting questions is free for the customer and not for us
const MAX_SUGGESTIONS_PER_DAY = 50;
const STALE_MINUTES = 60;
const UNSENT_MINUTES = 2;
// a read that breaks says nothing about the answer, which is paid for
const UNREADABLE_MINUTES = 24 * 60;
// a keyword search or rank check ends within a minute, one still running after
// this was cut off
const CUT_OFF_MINUTES = 5;
const CUT_OFF = 'This did not finish. You were not charged.';
const CHECK_FAILED =
  'No assistant could answer this time. Your credits were given back.';
const CANNOT_RUN = 'AI search checks cannot be run right now';
const STARTING = 'Another check is being started';
// A round reads every waiting answer at once, 8 seconds at worst, then asks the
// model about them, 10 seconds a call at worst. No call starts after 12 seconds,
// so a round ends within 22 and can't outlive its lock
const ROUND_LOCK_SECONDS = 25;
// Nobody waits on the sweep, so it asks about every answer of a weekly run, at
// most 15 of them, 5 at a time: its round ends within 38
const SWEEP_LOCK_SECONDS = 45;
const MODEL_CALLS_AT_ONCE = 5;
const LAST_MODEL_CALL_MS = 12 * 1000;
// how often a page that polls gets a round
const ROUND_EVERY_SECONDS = 10;
// a start waits 8 seconds on an old check, then 20 on its submissions
const START_LOCK_SECONDS = 45;

// 7 days after `from`, or after now when that has passed, so weeks the sweep
// missed are never made up
export const weekAfter = (from?: Date) => {
  const next = dayjs(from).add(DAYS_BETWEEN_RUNS, 'day');
  return (
    next.isAfter(dayjs()) ? next : dayjs().add(DAYS_BETWEEN_RUNS, 'day')
  ).toDate();
};

// one workspace failing never stops the rest of a cycle of the sweep
export const eachInSweep = async <T extends { id: string }>(
  what: string,
  rows: T[],
  work: (row: T) => Promise<unknown>
) => {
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
};

// the bell always rings, the email goes to who can open the workspace
export const tellWorkspace = async (
  notifications: NotificationService,
  org: string,
  emailOn: boolean,
  { subject, html, text }: SeoEmail
) => {
  await notifications.inAppNotification(org, subject, text);
  if (emailOn) {
    await notifications.sendWeeklyScoreEmails(org, subject, html);
  }
};

type RunningCheck = {
  id: string;
  brand: string;
  domain: string;
  competitors: string;
};

export const creditsFor = ({
  questions,
  engines,
}: {
  questions: string[];
  engines: string[];
}) => questions.length * engines.length * ANSWER_COST;

// The balance counts bought credits, which are spent after the plan's
// allowance. A charge the allowance does not cover keeps how much it did cover,
// its last argument, and one that it does is stored as before
export const allowancePart = (
  { left, extra = 0 }: { left: number; extra?: number },
  cost: number
): [] | [number] => (cost > left - extra ? [left - extra] : []);

// the refusal of a start the balance does not cover
export const notEnoughCredits = (org: string, message: string) =>
  new HttpException(
    SeoService.packsEnabled(org)
      ? `${message}. Extra credits can be bought on the SEO page.`
      : message,
    409
  );

// the brands of each answer come as they are stored
const readBrands = (answers: { status: string; brands: string | null }[]) =>
  answers.map((a) => ({
    status: a.status,
    brands: JSON.parse(a.brands || '[]') as BrandMatch[],
  }));

// a check's answers with their stored JSON read
const readAnswers = (
  answers: NonNullable<Awaited<ReturnType<SeoRepository['getCheck']>>>['answers']
) =>
  answers.map(({ citations, brands, others, ...answer }) => ({
    answer: {
      ...answer,
      citations: JSON.parse(citations || '[]') as AiCitation[],
      brands: JSON.parse(brands || '[]') as BrandMatch[],
    },
    others: others ? (JSON.parse(others) as string[]) : null,
  }));

export const toTracker = ({
  checks,
  ...tracker
}: NonNullable<Awaited<ReturnType<SeoRepository['getTracker']>>>) => ({
  ...tracker,
  weeklyCredits: creditsFor(tracker),
  // the newest were read, they are shown oldest first. The check it started from
  // asked up to 10 questions, so every point counts the tracked ones only
  history: [...checks].reverse().map(({ id, status, createdAt, answers }) => ({
    checkId: id,
    status,
    createdAt,
    score: scoreOf(
      readBrands(answers.filter((a) => tracker.questions.includes(a.question)))
    ),
  })),
});

@Injectable()
export class SeoService {
  constructor(
    private _seoRepository: SeoRepository,
    private _dataforseoService: DataforseoService,
    private _subscriptionService: SubscriptionService,
    private _post0AccessService: Post0AccessService,
    private _openAi: OpenaiService
  ) {}

  // whether the module is on at all. Whether a workspace has it is enabledFor
  static enabled() {
    return process.env.POST0_SEO_ENABLED === 'true';
  }

  // on, and either held to no list or the workspace is on it. Everything done
  // for a workspace asks here
  static enabledFor(org: string) {
    return SeoService.enabled() && (seoOrgs()?.includes(org) ?? true);
  }

  // whether AI apps connected over MCP get SEO tools, a switch of its own
  static mcpEnabled() {
    return SeoService.enabled() && process.env.POST0_SEO_MCP_ENABLED === 'true';
  }

  // whether packs of extra credits are sold, a switch of its own. What was
  // already bought counts whatever it says
  static packsEnabled(org: string) {
    return (
      SeoService.enabledFor(org) &&
      process.env.POST0_SEO_PACKS_ENABLED === 'true'
    );
  }

  assertEnabled(org: string) {
    if (!SeoService.enabledFor(org)) {
      throw new HttpException('Not found', 404);
    }
  }

  // Closes, and gives the credits back for, a lookup the server stopped in the
  // middle of. Returns the ones still going
  async closeCutOffLookups(org: string) {
    const running = await this._seoRepository.getRunningLookups(org);
    const cutOff = running.filter((p) => this.olderThan(p, CUT_OFF_MINUTES));
    await Promise.all(
      cutOff.map((p) =>
        this._seoRepository.endLookup(org, p.id, {
          status: 'failed',
          error: CUT_OFF,
          credits: 0,
          cost: 0,
        })
      )
    );
    return running.filter((p) => !cutOff.includes(p));
  }

  // closes a check nobody came back to
  private async closeStaleChecks(org: string) {
    await Promise.all(
      (await this._seoRepository.getRunningChecks(org))
        .filter((check) => this.olderThan(check, STALE_MINUTES))
        .map((check) => this.collect(org, check))
    );
  }

  // Work that stopped half way holds its credits until it is closed. Both tools
  // read the balance here, so both close all of it, of either tool, first
  async credits(org: string) {
    await Promise.all([
      this.closeCutOffLookups(org),
      this.closeStaleChecks(org),
    ]);
    return this.balance(org);
  }

  // The balance as it is stored, for a page that only reads what is stored. It
  // closes nothing, so it asks the provider nothing
  async balance(org: string) {
    // an install without Post0 plans has nothing to tell the two apart
    const pro =
      !this._post0AccessService.enabled() ||
      (await this._post0AccessService.hasActivePro(org));
    const limit = pro ? PRO_CREDITS : FREE_CREDITS;
    const from = pro ? dayjs.utc().startOf('month') : dayjs(0);
    const used = await this._subscriptionService.usedCredits(
      org,
      from,
      SEO_CREDITS_TYPE
    );
    // read after what was used, so work closing in between never adds credits
    const { extra, covered } = await this._subscriptionService.extraCredits(
      org,
      from,
      SEO_CREDITS_TYPE
    );

    return {
      // bought credits don't expire and don't count against the allowance
      left: Math.max(0, limit - (used - covered)) + extra,
      limit,
      monthly: pro,
      ...(extra ? { extra } : {}),
      ...(SeoService.packsEnabled(org) ? { canBuy: true } : {}),
    };
  }

  async countToday(what: string, org: string) {
    const key = `${what}:${org}:${dayjs.utc().format('YYYY-MM-DD')}`;
    const count = await ioRedis.incr(key);
    await ioRedis.expire(key, 24 * 3600);
    return count;
  }

  private olderThan(row: { createdAt: Date }, minutes: number) {
    return dayjs(row.createdAt).isBefore(dayjs().subtract(minutes, 'minute'));
  }

  private async finish(org: string, id: string) {
    const answers = await this._seoRepository.getAnswerStatuses(org, id);
    if (answers.some((a) => a.status === 'pending')) {
      return;
    }

    // an answer that failed is not paid for
    const credits =
      answers.filter((a) => a.status !== 'failed').length * ANSWER_COST;
    await this._seoRepository.endCheck(
      org,
      id,
      credits
        ? { status: 'done', credits }
        : { status: 'failed', error: CHECK_FAILED, credits }
    );
  }

  // Returns the text of an answer this call saved, so only one reader asks about
  // it
  private async read(
    org: string,
    answer: {
      id: string;
      engine: string;
      taskId: string | null;
      createdAt: Date;
    },
    brands: Brand[]
  ): Promise<string | undefined> {
    if (answer.taskId) {
      try {
        const read = await this._dataforseoService.readAiAnswer(
          answer.engine as SeoEngine,
          answer.taskId
        );
        if (read.state !== 'pending') {
          const { count } = await this._seoRepository.updatePendingAnswer(
            org,
            answer.id,
            {
              status: read.state,
              ...(read.cost ? { cost: read.cost } : {}),
              ...(read.state === 'answered'
                ? {
                    answer: read.answer,
                    citations: JSON.stringify(read.citations),
                    brands: JSON.stringify(
                      matchBrands(read.answer, read.citations, brands)
                    ),
                  }
                : {}),
            }
          );
          return count && read.state === 'answered' ? read.answer : undefined;
        }
      } catch (err) {
        console.error(`SEO answer ${answer.id} could not be read:`, err);
        // the next reader asks again
        if (!this.olderThan(answer, UNREADABLE_MINUTES)) {
          return;
        }
      }
    }

    if (this.olderThan(answer, answer.taskId ? STALE_MINUTES : UNSENT_MINUTES)) {
      await this._seoRepository.updatePendingAnswer(org, answer.id, {
        status: 'failed',
      });
    }
  }

  // Who the answer recommends that the customer did not list. An extra on top of
  // a saved answer: it never fails it and costs no credits. One that did not
  // work saves nothing, which reads as unknown rather than as nobody
  private async findOtherBrands(
    org: string,
    id: string,
    answer: string,
    brands: Brand[]
  ) {
    try {
      const names = await this._openAi.listRecommendedBrands(
        answer,
        brands.map((p) => p.name)
      );
      await this._seoRepository.saveOtherBrands(
        org,
        id,
        JSON.stringify(otherBrands(answer, names, brands))
      );
    } catch (err) {
      console.error(`SEO answer ${id}: no other brands saved:`, err);
    }
  }

  // Whoever looks at a running check fetches what the provider has ready, which
  // costs nothing. A weekly run has no reader, so the sweep looks. The model is
  // asked for the customer reading the check, as long as a request may take, and
  // by the sweep about all of them. Anyone else is closing old work on the way to
  // something with its own time to spend
  async collect(
    org: string,
    check: RunningCheck,
    { askModel }: { askModel?: 'in_time' | 'all' } = {}
  ) {
    const key = `seoCollect:${check.id}`;
    const started = Date.now();
    const lock = askModel === 'all' ? SWEEP_LOCK_SECONDS : ROUND_LOCK_SECONDS;
    if (!(await ioRedis.set(key, '1', 'EX', lock, 'NX'))) {
      return;
    }

    try {
      const brands: Brand[] = [
        { name: check.brand, domain: check.domain, own: true },
        ...(JSON.parse(check.competitors) as Omit<Brand, 'own'>[]).map((p) => ({
          ...p,
          own: false,
        })),
      ];
      const pending = await this._seoRepository.getPendingAnswers(
        org,
        check.id
      );
      const inTurn = pLimit(MODEL_CALLS_AT_ONCE);
      await Promise.all(
        pending.map(async (answer) => {
          const text = await this.read(org, answer, brands);
          if (text && askModel) {
            await inTurn(async () => {
              if (
                askModel === 'all' ||
                Date.now() - started < LAST_MODEL_CALL_MS
              ) {
                await this.findOtherBrands(org, answer.id, text, brands);
              }
            });
          }
        })
      );

      // Only the holder of the lock closes a check, and it does so after its
      // model calls, so none is ever done with a call still open
      await this.finish(org, check.id);
    } finally {
      const left =
        ROUND_EVERY_SECONDS - Math.floor((Date.now() - started) / 1000);
      await (left > 0 ? ioRedis.expire(key, left) : ioRedis.del(key));
    }
  }

  private async submit(
    org: string,
    { id, question, engine }: { id: string; question: string; engine: string }
  ) {
    let task: { taskId: string; cost: number };
    try {
      task = await this._dataforseoService.submitAiAnswer(
        engine as SeoEngine,
        question,
        id
      );
    } catch (err) {
      // never sent again, a call that timed out may have been billed
      console.error(`SEO answer ${id} could not be submitted:`, err);
      await this._seoRepository.updatePendingAnswer(org, id, {
        status: 'failed',
        cost: err instanceof DataforseoError ? err.cost : 0,
      });
      return;
    }

    try {
      await this._seoRepository.updatePendingAnswer(org, id, task);
    } catch (err) {
      // the question is paid for, so it is not recorded as refused
      console.error(
        `SEO answer ${id}: task ${task.taskId}, cost ${task.cost}, was not saved:`,
        err
      );
    }
  }

  async getChecks(org: string) {
    this.assertEnabled(org);
    // before the list, which must show what reading the balance closed
    const credits = await this.credits(org);
    const [checks, tracker] = await Promise.all([
      this._seoRepository.getChecks(org),
      this._seoRepository.getTracker(org),
    ]);

    return {
      credits,
      cost: { answer: ANSWER_COST },
      engines: Object.entries(SEO_ENGINES).map(([id, label]) => ({
        id,
        label,
      })),
      checks: checks.map(({ answers, ...check }) => {
        const { answered, named } = tally(readBrands(answers));
        return { ...check, answers: answers.length, named, answered };
      }),
      tracker: tracker ? toTracker(tracker) : null,
    };
  }

  async getCheck(org: string, id: string) {
    this.assertEnabled(org);
    let check = await this._seoRepository.getCheck(org, id);
    if (check?.status === 'running') {
      await this.collect(org, check, { askModel: 'in_time' });
      check = await this._seoRepository.getCheck(org, id);
    }
    if (!check) {
      throw new HttpException('Check not found', 404);
    }

    const competitors = JSON.parse(check.competitors) as Omit<Brand, 'own'>[];
    const read = readAnswers(check.answers);
    const answers = read.map((p) => p.answer);

    return {
      ...check,
      competitors,
      answers,
      summary: summarize(answers),
      insights: insights(
        read.map(({ answer, others }) => ({ ...answer, others })),
        check,
        competitors
      ),
    };
  }

  async getTodos(org: string, id: string) {
    this.assertEnabled(org);
    return this.makeTodos(org, id);
  }

  // What to do next, made once from what a finished check stores and kept on
  // it, at no cost in credits
  async makeTodos(org: string, id: string): Promise<SeoTodos> {
    const state = await this._seoRepository.getTodoState(org, id);
    if (!state) {
      throw new HttpException('Check not found', 404);
    }
    if (state.todos) {
      return { todos: JSON.parse(state.todos), making: false };
    }
    if (state.status !== 'done' || state.todoTries >= TODO_TRIES) {
      return { todos: null, making: false };
    }

    const key = `seoTodos:${id}`;
    if (!(await ioRedis.set(key, '1', 'EX', TODO_LOCK_SECONDS, 'NX'))) {
      return { todos: null, making: true };
    }

    try {
      const { count } = await this._seoRepository.claimTodoTry(
        org,
        id,
        TODO_TRIES
      );
      // saved by another reader since the look above
      if (!count) {
        return { todos: null, making: true };
      }

      const check = (await this._seoRepository.getCheck(org, id))!;
      const input = todoInput(
        check,
        JSON.parse(check.competitors),
        readAnswers(check.answers).map(({ answer, others }) => ({
          ...answer,
          others,
        }))
      );
      // nothing was answered, so there is nothing to go by
      const todos = input.score
        ? keepTodos(await this._openAi.suggestSeoTodos(input), input)
        : [];
      await this._seoRepository.saveTodos(org, id, JSON.stringify(todos));
      return { todos, making: false };
    } catch (err) {
      console.error(`SEO check ${id}: no to-do list:`, err);
      return { todos: null, making: false };
    } finally {
      await ioRedis.del(key);
    }
  }

  async startCheck(org: string, body: StartSeoCheckDto) {
    this.assertEnabled(org);
    if (!this._dataforseoService.enabled()) {
      throw new HttpException(CANNOT_RUN, 503);
    }

    return this.withStartLock(org, STARTING, () =>
      this.createAndSubmit(org, body)
    );
  }

  // A weekly run starts the way a check the customer starts does, under the
  // same lock, limits and charge
  startRun(org: string, body: StartSeoCheckDto, run: SeoRun) {
    return this.withStartLock(org, STARTING, () =>
      this.createAndSubmit(org, body, run)
    );
  }

  // one at a time of what `key` names, so that a double click starts one
  async withLock<T>(
    key: string,
    seconds: number,
    busy: string,
    work: () => Promise<T>
  ) {
    if (!(await ioRedis.set(key, '1', 'EX', seconds, 'NX'))) {
      throw new HttpException(busy, 429);
    }

    try {
      return await work();
    } finally {
      await ioRedis.del(key);
    }
  }

  // Everything that spends SEO credits starts under it: two starts at the same
  // moment would both see the same credits
  withStartLock<T>(org: string, busy: string, work: () => Promise<T>) {
    return this.withLock(`seoStart:${org}`, START_LOCK_SECONDS, busy, work);
  }

  private async createAndSubmit(
    org: string,
    { brand, domain, competitors, questions, engines }: StartSeoCheckDto,
    run?: SeoRun
  ) {
    // one that has its answers but was never opened must not block the next
    await Promise.all(
      (await this._seoRepository.getRunningChecks(org)).map((check) =>
        this.collect(org, check)
      )
    );
    if ((await this._seoRepository.getRunningChecks(org)).length) {
      throw new HttpException(
        'A check is already running. Wait for it to finish.',
        429
      );
    }

    const cost = creditsFor({ questions, engines });
    const balance = await this.credits(org);
    if (balance.left < cost) {
      throw notEnoughCredits(org, 'Not enough credits for this check');
    }

    if ((await this.countToday('seoChecks', org)) > MAX_CHECKS_PER_DAY) {
      throw new HttpException(
        'You ran a lot of checks today. Try again tomorrow.',
        429
      );
    }

    const check = {
      brand,
      domain,
      competitors: JSON.stringify(
        (competitors || []).map(({ name, domain }) => ({ name, domain }))
      ),
      credits: cost,
    };
    const asked = questions.flatMap((question) =>
      engines.map((engine) => ({ question, engine }))
    );
    const created = await (run
      ? this._seoRepository.createRunCheck(org, run, check, asked)
      : this._seoRepository.createCheck(org, check, asked));
    // another sweep took this week's run
    if (!created) {
      return;
    }
    const { id, answers } = created;

    try {
      // the check id is the id of the charge, which is how it is refunded
      await this._subscriptionService.chargeCredits(
        id,
        org,
        SEO_CREDITS_TYPE,
        cost,
        ...allowancePart(balance, cost)
      );
    } catch (err) {
      console.error(`Could not charge SEO check ${id}:`, err);
      await Promise.all(
        answers.map((answer) =>
          this._seoRepository.updatePendingAnswer(org, answer.id, {
            status: 'failed',
          })
        )
      );
      await this.finish(org, id);
      throw new HttpException(CANNOT_RUN, 503);
    }

    // at most 30, and all at once so that a start stays short
    await Promise.all(answers.map((answer) => this.submit(org, answer)));
    // every question may have been refused
    await this.finish(org, id);

    return { id };
  }

  async suggestQuestions(
    org: string,
    { brand, domain, description }: SuggestSeoQuestionsDto
  ) {
    this.assertEnabled(org);
    if (
      (await this.countToday('seoQuestions', org)) > MAX_SUGGESTIONS_PER_DAY
    ) {
      throw new HttpException(
        'You asked for a lot of questions today. Try again tomorrow.',
        429
      );
    }

    try {
      const suggested = await this._openAi.suggestSeoQuestions(
        brand,
        domain,
        description
      );
      const questions = uniqBy(
        (suggested?.questions || [])
          .map((p) => p.trim())
          .filter((p) => p.length >= 5 && p.length <= 300),
        (p) => p.toLowerCase()
      ).slice(0, 5);
      if (questions.length < 5) {
        throw new Error('The suggested questions came back incomplete');
      }

      return { questions };
    } catch (err) {
      throw generationError(err);
    }
  }
}
