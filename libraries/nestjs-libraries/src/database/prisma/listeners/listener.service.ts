import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { TypedSearchAttributes } from '@temporalio/common';
import { TemporalService } from 'nestjs-temporal-core';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import {
  FoundItem,
  isWriteConflict,
  JobListener,
  ListenerMatchRow,
  ListenerRepository,
  ListenerRow,
  ListenerRunRow,
} from '@post0/nestjs-libraries/database/prisma/listeners/listener.repository';
import { Post0AccessService } from '@post0/nestjs-libraries/database/prisma/post0/post0-access.service';
import { pricing } from '@post0/nestjs-libraries/database/prisma/subscriptions/pricing';
import { SubscriptionService } from '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import {
  GetMatchesDto,
  SaveListenerDto,
  UpdateMatchDto,
} from '@post0/nestjs-libraries/dtos/listeners/listener.dto';
import { asText } from '@post0/nestjs-libraries/integrations/social/public-link';
import { ListeningManager } from '@post0/nestjs-libraries/listening/listening.manager';
import { OpenaiService } from '@post0/nestjs-libraries/openai/openai.service';
import { organizationId } from '@post0/nestjs-libraries/temporal/temporal.search.attribute';

dayjs.extend(utc);

const MAX_LISTENERS = 2;
// A day's runs of a workspace: each listener once, and once more for each that
// was removed and added again
const MAX_RUNS_PER_DAY = 2 * MAX_LISTENERS;
const NO_RUNS_LEFT = "You have used today's checks, try again tomorrow.";
// A first guess, to be set from real results
const KEEP_SCORE = 70;
const SCORE_BATCH = 25;
// The most one attempt can spend on scoring, the rest waits for tomorrow
const MAX_BATCHES = 8;
// How long a rejected conversation is remembered
const REJECTED_DAYS = 30;
const DUE_PER_SWEEP = 100;
// The sweep looks every 15 minutes, a later minute could be passed by until
// the day is over
const LAST_RUN_MINUTE = 23 * 60 + 30;
const PAUSED = 'Listening is paused.';

const today = () => dayjs.utc().format('YYYY-MM-DD');

const minuteOfDay = () => {
  const now = dayjs.utc();
  return now.diff(now.startOf('day'), 'minute');
};

const asConflict = (error: unknown): never => {
  if (isWriteConflict(error)) {
    throw new ConflictException('Your listeners just changed, try again.');
  }
  throw error;
};

export type ListenerRun = {
  running: boolean;
  checkedAt: string | null;
  found: number;
  error: string | null;
  unavailable: string[];
};

export type Listener = {
  id: string;
  name: string;
  description: string;
  questions: string[];
  active: boolean;
  lastRun: ListenerRun | null;
};

export type ListenerMatch = {
  id: string;
  listenerId: string;
  site: string;
  url: string;
  title: string;
  snippet: string;
  score: number;
  idea: string;
  usedAt: string | null;
  createdAt: string;
};

const toValues = ({
  name,
  description,
  questions,
  active,
}: SaveListenerDto) => ({ name, description, questions, active });

const toMatch = (row: ListenerMatchRow): ListenerMatch => ({
  id: row.id,
  listenerId: row.listenerId,
  site: new URL(row.url).hostname.replace(/^www\./, ''),
  url: row.url,
  title: row.title,
  snippet: row.snippet,
  score: row.score,
  idea: row.idea,
  usedAt: row.usedAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
});

// An item the model left out counts as 0, so it is not asked about again.
// Only a kept item has an idea, the title stands in when the model gave none.
const toScore = (
  item: { id: string; title: string },
  answer: { score: number; idea: string | null } | undefined
) => {
  const score = Math.round(Math.min(100, Math.max(0, answer?.score ?? 0)));
  return {
    id: item.id,
    score,
    idea: score >= KEEP_SCORE ? asText(answer?.idea) ?? item.title : null,
  };
};

@Injectable()
export class ListenerService {
  constructor(
    private _listenerRepository: ListenerRepository,
    private _listeningManager: ListeningManager,
    private _openaiService: OpenaiService,
    private _post0AccessService: Post0AccessService,
    private _subscriptionService: SubscriptionService,
    private _temporalService: TemporalService
  ) {}

  static enabled() {
    return process.env.POST0_LISTENING_ENABLED === 'true';
  }

  async list(orgId: string) {
    const rows = await this._listenerRepository.list(orgId);

    return {
      limit: MAX_LISTENERS,
      listeners: rows.map((row) => this.toListener(row)),
    };
  }

  async create(orgId: string, body: SaveListenerDto) {
    this.assertEnabled();
    if (body.active) {
      await this.assertRunsLeft(orgId);
    }
    const created = await this.createWithinLimit(orgId, body);
    if (body.active) {
      await this.start(orgId, created.id);
    }

    return this.toListener(await this.existing(orgId, created.id));
  }

  async update(orgId: string, id: string, body: SaveListenerDto) {
    this.assertEnabled();
    const current = await this.existing(orgId, id);
    const turnedOn = body.active && !current.active;
    if (turnedOn && current.runs[0]?.day !== today()) {
      await this.assertRunsLeft(orgId);
    }
    await this._listenerRepository.update(orgId, id, toValues(body));
    if (turnedOn) {
      await this.start(orgId, id);
    }

    return this.toListener(await this.existing(orgId, id));
  }

  async remove(orgId: string, id: string) {
    const { count } = await this._listenerRepository.remove(orgId, id);
    if (!count) {
      throw new NotFoundException('Listener not found.');
    }
    return { id };
  }

  // A run that already finished today is returned as it is
  async runNow(orgId: string, id: string) {
    this.assertEnabled();
    const listener = await this.existing(orgId, id);
    if (!listener.active) {
      throw new BadRequestException('Turn this listener on first.');
    }

    const run = await this.start(orgId, id);
    if (!run) {
      throw new BadRequestException(NO_RUNS_LEFT);
    }

    return this.toRun(run);
  }

  async matches(orgId: string, query: GetMatchesDto) {
    const { pages, results } = await this._listenerRepository.matches(
      orgId,
      query.listenerId,
      query.page ?? 1
    );

    return { pages, results: results.map(toMatch) };
  }

  async updateMatch(orgId: string, id: string, body: UpdateMatchDto) {
    const current = await this.match(orgId, id);
    await this._listenerRepository.updateMatch(orgId, id, {
      ...(body.used !== undefined && {
        usedAt: body.used ? current.usedAt ?? new Date() : null,
      }),
      ...(body.dismissed !== undefined && {
        dismissedAt: body.dismissed ? new Date() : null,
      }),
    });

    return toMatch(await this.match(orgId, id));
  }

  async startDue() {
    if (!ListenerService.enabled()) {
      return;
    }

    for (const listener of await this._listenerRepository.due(
      today(),
      minuteOfDay(),
      DUE_PER_SWEEP
    )) {
      await this.start(listener.organizationId, listener.id);
    }
  }

  // Safe to run any number of times, each step asks the rows what is left
  async run(runId: string) {
    const run = await this._listenerRepository.getRun(runId);
    if (!run || run.finishedAt) {
      return;
    }

    const reason = await this.whyNot(run.listener);
    if (reason) {
      await this._listenerRepository.finishRun(runId, reason);
      return;
    }

    if (!run.searchedAt) {
      const { found, unavailable } = await this.ask(run.listener.questions);
      await this._listenerRepository.saveFound(run, found, unavailable);
    }

    for (let batch = 0; batch < MAX_BATCHES; batch++) {
      const waiting = await this._listenerRepository.waiting(
        run.listenerId,
        SCORE_BATCH
      );
      if (!waiting.length) {
        break;
      }

      const answers = await this._openaiService.scoreConversations(
        run.listener.description,
        waiting,
        KEEP_SCORE
      );
      await this._listenerRepository.saveScores(
        waiting.map((item, index) => toScore(item, answers.get(index)))
      );
    }

    await this._listenerRepository.dropRejected(
      run.listenerId,
      dayjs().subtract(REJECTED_DAYS, 'day').toDate()
    );
    // A pause leaves nothing waiting, which is not the same as done. A run
    // closed with a reason is opened again when the listener is.
    const latest = await this._listenerRepository.getRun(runId);
    await this._listenerRepository.finishRun(
      runId,
      latest && this.isOff(latest.listener) ? PAUSED : null
    );
  }

  async failRun(runId: string) {
    await this._listenerRepository.finishRun(
      runId,
      'We could not check today. Try again.'
    );
  }

  // The only way a run begins. A start that Temporal refuses is not an error:
  // the run stays open and the next sweep starts it.
  private async start(orgId: string, listenerId: string) {
    const run = await this._listenerRepository
      .openRun(orgId, listenerId, today(), MAX_RUNS_PER_DAY)
      .catch(asConflict);
    if (run && !run.finishedAt) {
      try {
        await this._temporalService.client
          .getRawClient()
          ?.workflow.start('listenerRunWorkflow', {
            workflowId: `listener-run-${run.id}`,
            taskQueue: 'main',
            args: [{ runId: run.id }],
            workflowIdConflictPolicy: 'USE_EXISTING',
            typedSearchAttributes: new TypedSearchAttributes([
              { key: organizationId, value: orgId },
            ]),
          });
      } catch (err) {
        console.error(`Could not start listener run ${run.id}:`, err);
      }
    }
    return run;
  }

  // Why a listener may not spend now, or nothing. The plan is checked here and
  // not at a payment webhook: every run passes here, whichever store the plan
  // was bought in. A plan that cannot be looked up throws, so nothing is spent.
  private async whyNot(listener: JobListener) {
    if (this.isOff(listener)) {
      return PAUSED;
    }

    const tier = await this._post0AccessService.planTier(
      listener.organizationId,
      await this._subscriptionService.getSubscriptionByOrganizationId(
        listener.organizationId
      )
    );
    if (!pricing[tier].ai) {
      await this._listenerRepository.pauseAll(listener.organizationId);
      return 'Your plan does not include listening.';
    }

    if (!this._listeningManager.getSources().length) {
      return 'Listening is not set up yet.';
    }

    return undefined;
  }

  private isOff(listener: JobListener) {
    return (
      !ListenerService.enabled() ||
      !listener.active ||
      !!listener.deletedAt ||
      !!listener.organization.deletedAt
    );
  }

  // A source that fails is named and what it did find is kept. When no
  // question got an answer at all this throws, and the run is tried again.
  private async ask(questions: string[]) {
    const found: FoundItem[] = [];
    const unavailable = new Set<string>();
    let answered = false;

    await Promise.all(
      this._listeningManager.getSources().map(async (source) => {
        // one at a time, a search service limits how fast it is asked
        for (const question of questions) {
          try {
            const results = await source.search(question);
            answered = true;
            found.push(
              ...results.map(({ url, title, snippet }) => ({
                url,
                title,
                snippet,
                source: source.identifier,
              }))
            );
          } catch (err) {
            console.error(`Listening source ${source.identifier} failed:`, err);
            unavailable.add(source.identifier);
          }
        }
      })
    );

    if (!answered) {
      throw new Error('No listening source answered');
    }

    return { found, unavailable: [...unavailable] };
  }

  private async createWithinLimit(orgId: string, body: SaveListenerDto) {
    const runMinute = Math.min(minuteOfDay(), LAST_RUN_MINUTE);
    const created = await this._listenerRepository
      .create(orgId, { ...toValues(body), runMinute }, MAX_LISTENERS)
      .catch(asConflict);
    if (!created) {
      throw new BadRequestException(
        `You can have ${MAX_LISTENERS} listeners, delete one first.`
      );
    }
    return created;
  }

  private toRun(run: ListenerRunRow): ListenerRun {
    return {
      running: !run.finishedAt,
      checkedAt: run.finishedAt?.toISOString() ?? null,
      found: run._count.items,
      error: run.error,
      unavailable: run.unavailable.map((identifier) =>
        this._listeningManager.nameOf(identifier)
      ),
    };
  }

  private toListener({ runs, ...listener }: ListenerRow): Listener {
    return { ...listener, lastRun: runs[0] ? this.toRun(runs[0]) : null };
  }

  private async existing(orgId: string, id: string) {
    const row = await this._listenerRepository.getById(orgId, id);
    if (!row) {
      throw new NotFoundException('Listener not found.');
    }
    return row;
  }

  private async match(orgId: string, id: string) {
    const row = await this._listenerRepository.getMatch(orgId, id);
    if (!row) {
      throw new NotFoundException('Match not found.');
    }
    return row;
  }

  private async assertRunsLeft(orgId: string) {
    const runs = await this._listenerRepository.countRuns(orgId, today());
    if (runs >= MAX_RUNS_PER_DAY) {
      throw new BadRequestException(NO_RUNS_LEFT);
    }
  }

  private assertEnabled() {
    if (!ListenerService.enabled()) {
      throw new ServiceUnavailableException('Listening is not turned on.');
    }
  }
}
