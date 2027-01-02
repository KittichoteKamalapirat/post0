import dayjs from 'dayjs';
import { AiAnswer } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { RankWeek } from './seo.email';
import { SeoLookupService } from './seo.lookup.service';
import { rankMemory } from './seo.rank.memory';
import { SeoRankTrackerService } from './seo.rank.tracker.service';
import { SeoWebsiteService } from './seo.website.service';
import { SeoService } from './seo.service';
import { SeoTrackerService } from './seo.tracker.service';

// the service is mocked below for what it pulls in, the ledger math is real
const { SubscriptionService } = jest.requireActual(
  '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service'
);

const mockCounts = new Map<string, number>();
// when each lock runs out
const mockLocks = new Map<string, number>();
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    incr: async (key: string) => {
      mockCounts.set(key, (mockCounts.get(key) || 0) + 1);
      return mockCounts.get(key);
    },
    expire: async (key: string, seconds: number) => {
      if (mockLocks.has(key)) {
        mockLocks.set(key, Date.now() + seconds * 1000);
      }
      return 1;
    },
    set: async (key: string, _: string, __: string, seconds: number) => {
      if ((mockLocks.get(key) ?? 0) > Date.now()) {
        return null;
      }
      mockLocks.set(key, Date.now() + seconds * 1000);
      return 'OK';
    },
    del: async (key: string) => mockLocks.delete(key),
  },
}));
jest.mock('@post0/nestjs-libraries/openai/openai.service', () => ({
  OpenaiService: class {},
}));
jest.mock(
  '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service',
  () => ({ SubscriptionService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/post0/post0-access.service',
  () => ({ Post0AccessService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/notifications/notification.service',
  () => ({ NotificationService: class {} })
);

const status = (code: number) => ({ status: code });
const QUESTIONS = ['Which tool schedules posts?', 'Which one is cheapest?'];
const inDays = (days: number) => dayjs().add(days, 'day');
const named = (answer = 'Acme.'): AiAnswer => ({
  state: 'answered',
  answer,
  citations: [],
});

// the rows the two services read and write, kept in memory
const setup = ({ configured = true, ranking = false } = {}) => {
  const checks: any[] = [];
  const answers: any[] = [];
  const trackers: any[] = [];
  const deleted = new Set<string>();
  let charges: {
    id: string;
    org: string;
    at: Date;
    credits: number;
    allowanceCredits?: number;
  }[] = [];
  let replies: (engine: string, question: string) => AiAnswer = () => named();

  const submit = jest.fn(async (_: string, __: string, tag: string) => ({
    taskId: tag,
    cost: 0.002,
  }));
  const recommend = jest.fn(async (): Promise<string[]> => ['Buffer']);
  const toDo = jest.fn(
    async (): Promise<any[]> => [
      {
        kind: 'post',
        title: 'Write a post about prices',
        why: 'People ask which one is cheapest.',
        question: QUESTIONS[1],
        domain: null,
      },
    ]
  );
  // the bell's line, and the email to the members of the workspace
  const bell = jest.fn(
    async (_org: string, _subject: string, _text: string) => undefined
  );
  const email = jest.fn(
    async (_org: string, _subject: string, _html: string) => undefined
  );
  // the plan lookup, a call to RevenueCat in production
  const plan = jest.fn(async () => true);
  const charge = jest.fn(
    async (
      id: string,
      org: string,
      _type: string,
      credits: number,
      allowanceCredits?: number
    ) => {
      charges.push({ id, org, at: new Date(), credits, allowanceCredits });
    }
  );

  // what becomes of a charge when its row ends
  const settle = (id: string, credits: number) => {
    charges = charges.flatMap((c) =>
      c.id !== id ? [c] : credits ? [{ ...c, credits }] : []
    );
  };
  // where acme.com is on Google for a keyword
  const places: Record<string, number> = {
    'post scheduler': 8,
    'social calendar': 3,
  };
  const owns = (org: string, checkId: string) =>
    checks.some((c) => c.id === checkId && c.organizationId === org);
  const answersOf = (checkId: string) =>
    answers.filter((a) => a.checkId === checkId).map((a) => ({ ...a }));
  const active = (id: string) =>
    trackers.find((t) => t.id === id && !t.deletedAt);
  const live = (t: any) => !t.deletedAt && !deleted.has(t.organizationId);
  const swept = (row: { organizationId: string }, orgs?: string[]) =>
    !orgs || orgs.includes(row.organizationId);
  const createCheck = async (
    organizationId: string,
    data: any,
    rows: any[]
  ) => {
    const id = `check-${checks.length + 1}`;
    checks.push({
      id,
      organizationId,
      status: 'running',
      error: null,
      trackerId: null,
      createdAt: new Date(),
      todos: null,
      todoTries: 0,
      reportDue: false,
      ...data,
    });
    const created = rows.map((row, index) => ({
      id: `${id}-answer-${index}`,
      checkId: id,
      status: 'pending',
      taskId: null,
      answer: null,
      citations: null,
      brands: null,
      others: null,
      createdAt: new Date(),
      ...row,
    }));
    answers.push(...created);
    return { id, answers: created.map((a) => ({ ...a })) };
  };

  const repository = {
    createCheck: jest.fn(createCheck),
    createRunCheck: jest.fn(
      async (org: string, run: any, data: any, rows: any[]) => {
        const tracker = active(run.trackerId);
        if (
          !tracker ||
          tracker.pausedReason ||
          +tracker.nextRunAt !== +run.due
        ) {
          return;
        }
        tracker.nextRunAt = run.next;
        return createCheck(
          org,
          { ...data, trackerId: tracker.id, reportDue: true },
          rows
        );
      }
    ),
    getChecks: async (org: string) =>
      checks
        .filter((c) => c.organizationId === org)
        .map((c) => ({ ...c, answers: answersOf(c.id) }))
        .reverse(),
    getCheck: async (org: string, id: string) =>
      owns(org, id)
        ? { ...checks.find((c) => c.id === id), answers: answersOf(id) }
        : null,
    getRunningChecks: async (org: string) =>
      checks
        .filter((c) => c.organizationId === org && c.status === 'running')
        .map((c) => ({ ...c })),
    getRunningTrackerChecks: async (_: number, orgs?: string[]) =>
      checks
        .filter(
          (c) =>
            c.trackerId &&
            c.status === 'running' &&
            !deleted.has(c.organizationId) &&
            swept(c, orgs)
        )
        .map((c) => ({ ...c })),
    getRunsToReport: async (take: number, orgs?: string[]) =>
      checks
        .filter(
          (c) =>
            swept(c, orgs) &&
            c.reportDue &&
            c.status !== 'running' &&
            +c.createdAt >= +inDays(-7) &&
            !deleted.has(c.organizationId) &&
            active(c.trackerId)
        )
        .slice(0, take)
        .map((c) => ({ ...c })),
    // a website's weekly update that no email told of, none unless a test has one
    claimWebsiteReport: async (): Promise<{ count: number }> => ({ count: 0 }),
    getWebsite: async (): Promise<object | null> => null,
    getSiteSnapshots: async (): Promise<object[]> => [],
    claimRunReport: async (org: string, id: string) => {
      const check = checks.find(
        (c) => c.id === id && c.reportDue && owns(org, id)
      );
      if (check) {
        check.reportDue = false;
      }
      return { count: check ? 1 : 0 };
    },
    getTodoState: async (org: string, id: string) =>
      owns(org, id) ? { ...checks.find((c) => c.id === id) } : null,
    claimTodoTry: async (_: string, id: string) => {
      checks.find((c) => c.id === id).todoTries++;
      return { count: 1 };
    },
    saveTodos: async (_: string, id: string, todos: string) => {
      checks.find((c) => c.id === id).todos = todos;
    },
    getPendingAnswers: async (org: string, checkId: string) =>
      owns(org, checkId)
        ? answersOf(checkId).filter((a) => a.status === 'pending')
        : [],
    getAnswerStatuses: async (org: string, checkId: string) =>
      owns(org, checkId) ? answersOf(checkId) : [],
    updatePendingAnswer: async (org: string, id: string, data: any) => {
      const answer = answers.find(
        (a) => a.id === id && a.status === 'pending' && owns(org, a.checkId)
      );
      if (answer) {
        Object.assign(answer, data);
      }
      return { count: answer ? 1 : 0 };
    },
    saveOtherBrands: async (_: string, id: string, others: string) => {
      answers.find((a) => a.id === id).others = others;
    },
    endCheck: async (org: string, id: string, data: any) => {
      const check = checks.find(
        (c) => c.id === id && c.status === 'running' && owns(org, id)
      );
      if (!check) {
        return;
      }
      Object.assign(check, data);
      settle(id, data.credits);
    },
    getRunningLookups: async (): Promise<[]> => [],
    getTracker: async (org: string) => {
      const tracker = trackers.find(
        (t) => t.organizationId === org && !t.deletedAt
      );
      return tracker
        ? {
            ...tracker,
            checks: checks
              .filter(
                (c) => c.trackerId === tracker.id && c.status !== 'running'
              )
              .sort((a, b) => +b.createdAt - +a.createdAt)
              .slice(0, 12)
              .map((c) => ({ ...c, answers: answersOf(c.id) })),
          }
        : null;
    },
    createTracker: async (org: string, data: any, checkId: string) => {
      const tracker = {
        id: `tracker-${trackers.length + 1}`,
        organizationId: org,
        pausedReason: null,
        deletedAt: null,
        emailEnabled: true,
        updatedAt: new Date(),
        ...data,
      };
      trackers.push(tracker);
      checks.find(
        (c) => c.id === checkId && c.organizationId === org
      ).trackerId = tracker.id;
      return { id: tracker.id };
    },
    stopTracker: async (org: string, id: string) => {
      const tracker = active(id);
      if (!tracker || tracker.organizationId !== org) {
        return { count: 0 };
      }
      tracker.deletedAt = new Date();
      return { count: 1 };
    },
    getDueTrackers: jest.fn(async (take?: number, orgs?: string[]) =>
      trackers
        .filter((t) => swept(t, orgs))
        .filter((t) => live(t) && !t.pausedReason && +t.nextRunAt <= Date.now())
        .slice(0, take)
        .map((t) => ({ ...t }))
    ),
    getPausedTrackers: async (take: number, orgs?: string[]) =>
      trackers
        .filter(
          (t) =>
            swept(t, orgs) &&
            live(t) &&
            t.pausedReason &&
            +t.updatedAt <= Date.now() - 60 * 60 * 1000
        )
        .slice(0, take)
        .map((t) => ({ ...t })),
    pauseTracker: async (org: string, id: string, due: Date) => {
      const tracker = active(id);
      if (
        tracker?.organizationId !== org ||
        tracker.pausedReason ||
        +tracker.nextRunAt !== +due
      ) {
        return { count: 0 };
      }
      Object.assign(tracker, {
        pausedReason: 'credits',
        updatedAt: new Date(),
      });
      return { count: 1 };
    },
    setTrackerEmail: async (org: string, id: string, on: boolean) => {
      const tracker = active(id);
      if (tracker?.organizationId !== org) {
        return { count: 0 };
      }
      tracker.emailEnabled = on;
      return { count: 1 };
    },
    setTrackerPause: async (
      org: string,
      id: string,
      pausedReason: string | null
    ) => {
      const tracker = active(id);
      if (tracker?.organizationId === org && tracker.pausedReason) {
        Object.assign(tracker, { pausedReason, updatedAt: new Date() });
      }
    },
  };

  const provider = {
    enabled: () => configured,
    submitAiAnswer: submit,
    readAiAnswer: async (engine: string, taskId: string) =>
      replies(engine, answers.find((a) => a.id === taskId).question),
    googleResults: async (keyword: string) => ({
      results: [
        {
          position: places[keyword],
          domain: 'acme.com',
          title: 'Acme',
          url: 'https://acme.com/a',
        },
      ],
      cost: 0.008,
    }),
  };
  const subscription = {
    usedCredits: async (org: string, from: dayjs.Dayjs) =>
      charges
        .filter((c) => c.org === org && !from.isAfter(c.at))
        .reduce((all, c) => all + c.credits, 0),
    chargeCredits: charge,
  };
  // the real ledger math, over these charges and purchases
  const purchases: { organizationId: string; credits: number }[] = [];
  const ledger = new SubscriptionService(
    {
      getCreditPurchases: async (org: string) =>
        purchases
          .filter((p) => p.organizationId === org)
          .map((p) => ({ ...p, removedCredits: 0 })),
      getPackCharges: async (org: string) =>
        charges
          .filter((c) => c.org === org && c.allowanceCredits !== undefined)
          .map((c) => ({ ...c, createdAt: c.at })),
    } as any,
    {} as any,
    {} as any,
    {} as any
  );
  Object.assign(subscription, {
    extraCredits: ledger.extraCredits.bind(ledger),
  });
  const service = new SeoService(
    repository as any,
    provider as any,
    subscription as any,
    { enabled: () => true, hasActivePro: plan } as any,
    { listRecommendedBrands: recommend, suggestSeoTodos: toDo } as any
  );
  // weekly rank tracking, which the sweep goes through this service for
  const rank = {
    startDueRuns: jest.fn(async (): Promise<void> => undefined),
    closeCutOffRuns: jest.fn(async (): Promise<void> => undefined),
    reportRuns: jest.fn(async (): Promise<void> => undefined),
    claimForEmail: jest.fn(async (): Promise<RankWeek | null> => null),
    dueSoon: jest.fn(async () => false),
  };
  // a website's numbers: its weekly update is run by the same sweep, and only
  // that is faked
  const website = Object.assign(
    new SeoWebsiteService(
      repository as any,
      service,
      {} as any,
      provider as any
    ),
    { startDueRuns: jest.fn(async (): Promise<void> => undefined) }
  );
  const notifications = {
    inAppNotification: bell,
    sendWeeklyScoreEmails: email,
  };
  // the real weekly rank tracking over the same rows, for one sweep of both
  const rankSide = () => {
    const memory = rankMemory({
      deleted,
      settle,
      aiTrackers: (org) =>
        trackers
          .filter((t) => t.organizationId === org && !t.deletedAt)
          .map((t) => ({
            ...t,
            checks: checks.filter((c) => c.trackerId === t.id && c.reportDue),
          })),
    });
    Object.assign(repository, memory.repository);
    const lookups = new SeoLookupService(
      repository as any,
      service,
      provider as any,
      subscription as any
    );
    return {
      ...memory,
      lookupService: lookups,
      service: new SeoRankTrackerService(
        repository as any,
        service,
        lookups,
        provider as any,
        notifications as any,
        website
      ),
    };
  };
  const ranks = ranking ? rankSide() : null;
  // the daily website strength numbers, with its own spec
  const strength = {
    startDueRuns: jest.fn(async (): Promise<void> => undefined),
  };
  const tracking = new SeoTrackerService(
    repository as any,
    service,
    provider as any,
    notifications as any,
    (ranks?.service ?? rank) as any,
    website,
    strength as any
  );

  // a finished check the customer ran by hand
  const checked = async ({
    org = 'org',
    questions = QUESTIONS,
    engines = ['chatgpt', 'gemini'],
    daysAgo = 0,
  } = {}) => {
    const { id } = await service.startCheck(org, {
      brand: 'Acme',
      domain: 'acme.com',
      competitors: [{ name: 'Rival', domain: 'rival.io' }],
      questions,
      engines: engines as any,
    });
    mockLocks.clear();
    await service.getCheck(org, id);
    mockLocks.clear();
    checks.find((c) => c.id === id).createdAt = inDays(-daysAgo).toDate();
    submit.mockClear();
    charge.mockClear();
    return id;
  };
  const tracked = async (options: Parameters<typeof checked>[0] = {}) => {
    const checkId = await checked(options);
    const { id } = await tracking.start(options.org || 'org', { checkId });
    return trackers.find((t) => t.id === id);
  };
  // a week goes by
  const makeDue = (tracker: any, daysAgo = 0) => {
    for (const check of checks.filter((c) => c.trackerId === tracker.id)) {
      check.createdAt = dayjs(check.createdAt).subtract(7, 'day').toDate();
    }
    tracker.nextRunAt = dayjs()
      .subtract(daysAgo, 'day')
      .subtract(1, 'second')
      .toDate();
  };
  // one cycle of the sweep, with the locks of the cycle before long gone
  const sweep = async () => {
    mockLocks.clear();
    await tracking.collectRuns();
    mockLocks.clear();
    await tracking.startDueRuns();
    mockLocks.clear();
  };
  const spend = (credits: number, org = 'org') =>
    charges.push({
      id: `spent-${charges.length}`,
      org,
      at: new Date(),
      credits,
    });
  const buy = (credits: number, org = 'org') =>
    purchases.push({ organizationId: org, credits });
  const unspend = () => {
    charges = charges.filter((c) => !c.id.startsWith('spent-'));
  };
  const runsOf = (tracker: any) =>
    checks.filter((c) => c.trackerId === tracker.id);
  // every paused tracker was last looked at over an hour ago
  const anHourLater = () => {
    for (const tracker of trackers) {
      tracker.updatedAt = dayjs(tracker.updatedAt)
        .subtract(61, 'minute')
        .toDate();
    }
  };

  // a rank check the customer ran, tracked every week from now
  const trackRanks = async (org = 'org') => {
    const { id } = (await ranks!.lookupService.checkRanks(org, {
      domain: 'acme.com',
      keywords: ['post scheduler', 'social calendar'],
      market: 'us',
    }))!;
    mockLocks.clear();
    await ranks!.service.start(org, { lookupId: id });
    mockLocks.clear();
  };

  return {
    service,
    tracking,
    rank,
    website,
    strength,
    ranks,
    places,
    trackRanks,
    repository,
    checks,
    answers,
    trackers,
    deleted,
    submit,
    charge,
    recommend,
    plan,
    toDo,
    bell,
    email,
    anHourLater,
    checked,
    tracked,
    makeDue,
    sweep,
    spend,
    buy,
    unspend,
    runsOf,
    charges: () => charges,
    reply: (by: typeof replies) => {
      replies = by;
    },
    left: async (org = 'org') => (await service.getChecks(org)).credits.left,
    view: async (org = 'org') => (await service.getChecks(org)).tracker,
  };
};

describe('SeoTrackerService', () => {
  beforeEach(() => {
    mockCounts.clear();
    mockLocks.clear();
    process.env.POST0_SEO_ENABLED = 'true';
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    delete process.env.POST0_SEO_ENABLED;
    jest.restoreAllMocks();
  });

  // a check, a rank check and both weekly trackers each ask whether there are
  // enough credits, and all of them go by the same balance
  describe('out of credits', () => {
    const ranking = {
      domain: 'acme.com',
      keywords: ['post scheduler', 'social calendar'],
      market: 'us' as const,
    };

    it('stops everything alike, and bought credits start all of it again', async () => {
      const world = setup({ ranking: true });
      const ai = await world.tracked();
      await world.trackRanks();
      const [rank] = world.ranks!.trackers;
      const longAgo = () => new Date(Date.now() - 2 * 60 * 60 * 1000);
      world.spend(300);
      world.makeDue(ai);
      rank.nextRunAt = longAgo();
      world.charge.mockClear();

      await world.sweep();

      expect([ai.pausedReason, rank.pausedReason]).toEqual([
        'credits',
        'credits',
      ]);
      await expect(world.checked()).rejects.toMatchObject({ status: 409 });
      await expect(
        world.ranks!.lookupService.checkRanks('org', ranking)
      ).rejects.toMatchObject({ status: 409 });
      expect(world.charge).not.toHaveBeenCalled();

      world.buy(500);
      world.anHourLater();
      rank.updatedAt = longAgo();
      await world.sweep();

      expect([ai.pausedReason, rank.pausedReason]).toEqual([null, null]);
      await world.checked();
      await world.ranks!.lookupService.checkRanks('org', ranking);
      // both weekly runs, one check and one rank check, none of it on the plan
      expect(
        world
          .charges()
          .slice(-4)
          .map((c) => [c.credits, c.allowanceCredits])
      ).toEqual([
        [4, 0],
        [2, 0],
        [4, 0],
        [2, 0],
      ]);
      expect(await world.left()).toBe(500 - 12);
    });
  });

  describe('starting from a check', () => {
    it('copies what the check asked, the first 5 questions only', async () => {
      const { tracked, trackers } = setup();
      const questions = [1, 2, 3, 4, 5, 6, 7].map((n) => `Question ${n}?`);

      await tracked({ questions, engines: ['chatgpt', 'gemini'] });

      expect(trackers).toEqual([
        expect.objectContaining({
          organizationId: 'org',
          brand: 'Acme',
          domain: 'acme.com',
          competitors: JSON.stringify([{ name: 'Rival', domain: 'rival.io' }]),
          questions: questions.slice(0, 5),
          engines: ['chatgpt', 'gemini'],
        }),
      ]);
    });

    it('shows that check as the first point of the history', async () => {
      const { checked, tracking, view } = setup();
      const checkId = await checked();

      await tracking.start('org', { checkId });

      expect(await view()).toMatchObject({
        brand: 'Acme',
        domain: 'acme.com',
        questions: QUESTIONS,
        engines: ['chatgpt', 'gemini'],
        pausedReason: null,
        weeklyCredits: 4,
        history: [
          {
            checkId,
            score: { percent: 100, mentioned: 4, answered: 4 },
          },
        ],
      });
    });

    // the check it starts from asks up to 10, every later run the first 5
    it('scores every point on the tracked questions only', async () => {
      const {
        checked,
        tracking,
        service,
        sweep,
        makeDue,
        trackers,
        view,
        reply,
      } = setup();
      // named in questions 6 to 10 only
      reply((_, question) =>
        named(Number(question.match(/\d+/)![0]) > 5 ? 'Acme.' : 'Rival.')
      );
      const checkId = await checked({
        questions: Array.from({ length: 10 }, (_, i) => `Question ${i + 1}?`),
        engines: ['chatgpt'],
      });
      await tracking.start('org', { checkId });
      makeDue(trackers[0]);
      await sweep();
      await sweep();

      const none = { percent: 0, mentioned: 0, answered: 5 };
      expect((await view()).history.map((p) => p.score)).toEqual([none, none]);
      // the check's own page still counts all it asked
      expect(
        (await service.getCheck('org', checkId)).insights.score
      ).toMatchObject({ percent: 50, answered: 10 });
    });

    it.each([
      { daysAgo: 2, inNextDays: 5 },
      { daysAgo: 30, inNextDays: 7 },
    ])(
      'runs next in $inNextDays days after a check $daysAgo days old',
      async ({ daysAgo, inNextDays }) => {
        const { tracked } = setup();

        const tracker = await tracked({ daysAgo });

        expect(
          Math.abs(inDays(inNextDays).diff(tracker.nextRunAt, 'minute'))
        ).toBeLessThan(2);
      }
    );

    it('keeps one weekly check for a workspace', async () => {
      const { checked, tracking, trackers } = setup();
      await tracking.start('org', { checkId: await checked() });

      await expect(
        tracking.start('org', { checkId: await checked() })
      ).rejects.toMatchObject({
        status: 409,
        message: 'You already have a weekly check. Stop it first.',
      });
      expect(trackers).toHaveLength(1);
    });

    it('does not track a check of another workspace, or one not finished', async () => {
      const { checked, tracking, service, reply, trackers } = setup();
      const theirs = await checked({ org: 'other' });
      reply(() => ({ state: 'pending' }));
      const { id: running } = await service.startCheck('org', {
        brand: 'Acme',
        domain: 'acme.com',
        questions: QUESTIONS,
        engines: ['chatgpt'],
      });

      await expect(
        tracking.start('org', { checkId: theirs })
      ).rejects.toMatchObject(status(404));
      await expect(
        tracking.start('org', { checkId: running })
      ).rejects.toMatchObject(status(400));
      expect(trackers).toEqual([]);
    });

    it('is not there with the switch off, and cannot start without the provider', async () => {
      const off = setup();
      const id = await off.checked();
      delete process.env.POST0_SEO_ENABLED;
      await expect(
        off.tracking.start('org', { checkId: id })
      ).rejects.toMatchObject(status(404));
      await expect(off.tracking.stop('org', 'any')).rejects.toMatchObject(
        status(404)
      );

      process.env.POST0_SEO_ENABLED = 'true';
      const unconfigured = setup({ configured: false });
      await expect(
        unconfigured.tracking.start('org', { checkId: id })
      ).rejects.toMatchObject(status(503));
    });

    it('stops for its own workspace, keeps the checks and can start again', async () => {
      const { tracked, tracking, view, checks, trackers } = setup();
      const tracker = await tracked();

      await expect(tracking.stop('other', tracker.id)).rejects.toMatchObject(
        status(404)
      );
      await tracking.stop('org', tracker.id);

      expect(await view()).toBeNull();
      expect(checks).toHaveLength(1);
      await expect(tracking.stop('org', tracker.id)).rejects.toMatchObject(
        status(404)
      );
      await tracking.start('org', { checkId: checks[0].id });
      expect(trackers).toHaveLength(2);
    });
  });

  describe('a weekly run', () => {
    it('asks again when due and charges what the same check costs by hand', async () => {
      const { tracked, sweep, makeDue, runsOf, submit, charge, service } =
        setup();
      const tracker = await tracked();
      await sweep();
      expect(submit).not.toHaveBeenCalled();

      makeDue(tracker);
      await sweep();

      const run = runsOf(tracker)[1];
      expect(run).toMatchObject({
        brand: 'Acme',
        domain: 'acme.com',
        competitors: JSON.stringify([{ name: 'Rival', domain: 'rival.io' }]),
      });
      expect(charge.mock.calls).toEqual([[run.id, 'org', 'seo_credits', 4]]);
      expect(submit).toHaveBeenCalledTimes(4);
      expect(
        Math.abs(inDays(7).diff(tracker.nextRunAt, 'minute'))
      ).toBeLessThan(2);
      expect((await service.getCheck('org', run.id)).answers).toHaveLength(4);
    });

    it('is collected by the next cycle, with nobody reading it', async () => {
      const {
        tracked,
        sweep,
        makeDue,
        runsOf,
        recommend,
        answers,
        view,
        reply,
      } = setup();
      const tracker = await tracked();
      reply(() => named('Acme beats Buffer.'));
      recommend.mockClear();
      makeDue(tracker);

      await sweep();
      expect(runsOf(tracker)[1].status).toBe('running');
      await sweep();

      const run = runsOf(tracker)[1];
      expect(run.status).toBe('done');
      // the other brands are looked up as for a customer's own read
      expect(recommend).toHaveBeenCalledTimes(4);
      expect(
        answers.filter((a) => a.checkId === run.id).map((a) => a.others)
      ).toEqual(Array(4).fill('["Buffer"]'));
      expect((await view()).history.map((p) => p.checkId)).toEqual([
        runsOf(tracker)[0].id,
        run.id,
      ]);
    });

    it('gives back the answers that failed', async () => {
      const { tracked, sweep, makeDue, reply, left, charges, runsOf } = setup();
      const tracker = await tracked();
      expect(await left()).toBe(296);
      reply((engine) =>
        engine === 'gemini'
          ? { state: 'failed', answer: null, citations: [] }
          : named()
      );
      makeDue(tracker);

      await sweep();
      await sweep();

      expect(charges()).toContainEqual(
        expect.objectContaining({ id: runsOf(tracker)[1].id, credits: 2 })
      );
      expect(await left()).toBe(294);
    });

    it('does nothing when run again', async () => {
      const { tracked, sweep, makeDue, checks, charge, submit } = setup();
      makeDue(await tracked());
      await sweep();
      await sweep();
      charge.mockClear();
      submit.mockClear();

      await sweep();
      await sweep();

      expect(checks).toHaveLength(2);
      expect(charge).not.toHaveBeenCalled();
      expect(submit).not.toHaveBeenCalled();
    });

    it('is started once when two sweeps read the same due tracker', async () => {
      const { tracked, tracking, makeDue, repository, runsOf, charge } =
        setup();
      const tracker = await tracked();
      makeDue(tracker);
      // both read the list before either has claimed it
      const due = await repository.getDueTrackers();
      repository.getDueTrackers.mockResolvedValueOnce(due);
      repository.getDueTrackers.mockResolvedValueOnce(due);

      await tracking.startDueRuns();
      await tracking.startDueRuns();

      expect(runsOf(tracker)).toHaveLength(2);
      expect(charge).toHaveBeenCalledTimes(1);
    });

    it('is not started twice by a retry of a cycle that broke half way', async () => {
      const { tracked, tracking, makeDue, runsOf, charge } = setup();
      const first = await tracked();
      const second = await tracked({ org: 'other' });
      makeDue(first);
      makeDue(second);
      charge.mockImplementationOnce(async () => {
        throw new Error('database down');
      });

      await tracking.startDueRuns();
      mockLocks.clear();
      await tracking.startDueRuns();

      // the one that could not be charged is not tried again this week
      expect([runsOf(first).length, runsOf(second).length]).toEqual([2, 2]);
      expect(charge).toHaveBeenCalledTimes(2);
      expect(runsOf(first)[1]).toMatchObject({ status: 'failed', credits: 0 });
    });

    it('waits while another check of the workspace is running', async () => {
      const { tracked, sweep, makeDue, service, reply, runsOf } = setup();
      const tracker = await tracked();
      reply(() => ({ state: 'pending' }));
      await service.startCheck('org', {
        brand: 'Acme',
        domain: 'acme.com',
        questions: QUESTIONS,
        engines: ['chatgpt'],
      });
      makeDue(tracker);
      const due = tracker.nextRunAt;

      await sweep();
      expect(runsOf(tracker)).toHaveLength(1);
      expect(tracker.nextRunAt).toBe(due);

      reply(() => named());
      await sweep();
      expect(runsOf(tracker)).toHaveLength(2);
    });

    it('keeps to the checks a day may run', async () => {
      const { tracked, sweep, makeDue, runsOf } = setup();
      const tracker = await tracked();
      mockCounts.set(`seoChecks:org:${dayjs().toISOString().slice(0, 10)}`, 20);
      makeDue(tracker);

      await sweep();

      expect(runsOf(tracker)).toHaveLength(1);
      mockCounts.clear();
      await sweep();
      expect(runsOf(tracker)).toHaveLength(2);
    });

    it('pauses without the credits for all of it, and goes on when there are enough', async () => {
      const {
        tracked,
        sweep,
        makeDue,
        spend,
        unspend,
        runsOf,
        charge,
        view,
        anHourLater,
      } = setup();
      const tracker = await tracked();
      // 3 left of 300, a run needs 4
      spend(293);
      makeDue(tracker);
      const due = tracker.nextRunAt;

      await sweep();
      await sweep();

      expect(charge).not.toHaveBeenCalled();
      expect(runsOf(tracker)).toHaveLength(1);
      expect(await view()).toMatchObject({
        pausedReason: 'credits',
        weeklyCredits: 4,
      });
      // the week is still owed
      expect(tracker.nextRunAt).toBe(due);
      expect(console.error).not.toHaveBeenCalled();

      unspend();
      anHourLater();
      await sweep();

      expect((await view()).pausedReason).toBeNull();
      expect(runsOf(tracker)).toHaveLength(2);
      expect(charge).toHaveBeenCalledTimes(1);
      expect(
        Math.abs(inDays(7).diff(tracker.nextRunAt, 'minute'))
      ).toBeLessThan(2);
    });

    it('makes up none of the weeks a long pause went past', async () => {
      const { tracked, sweep, makeDue, spend, unspend, runsOf, anHourLater } =
        setup();
      const tracker = await tracked();
      spend(296);
      makeDue(tracker, 21);
      await sweep();

      unspend();
      anHourLater();
      await sweep();
      await sweep();
      await sweep();

      expect(runsOf(tracker)).toHaveLength(2);
    });

    it.each([
      ['is still short', async () => true],
      [
        'cannot be checked',
        async (): Promise<boolean> => {
          throw new Error('RevenueCat is down');
        },
      ],
    ])(
      'looks at a paused tracker that %s once an hour, not every cycle',
      async (_, answer) => {
        const { tracked, sweep, makeDue, spend, plan, anHourLater } = setup();
        const tracker = await tracked();
        spend(296);
        makeDue(tracker);
        await sweep();
        plan.mockClear();
        plan.mockImplementation(answer);

        await sweep();
        expect(plan).not.toHaveBeenCalled();
        anHourLater();
        await sweep();
        await sweep();
        await sweep();

        expect(plan).toHaveBeenCalledTimes(1);
      }
    );

    it('takes on 40 due trackers a cycle, the rest the next', async () => {
      const { tracked, sweep, makeDue, checks } = setup();
      for (let n = 0; n < 41; n++) {
        makeDue(await tracked({ org: `org-${n}` }));
      }

      await sweep();
      expect(checks).toHaveLength(41 + 40);
      await sweep();
      expect(checks).toHaveLength(41 + 41);
    });

    // a model so slow that a customer's read would give up on the lookups
    const slowModel = (
      recommend: ReturnType<typeof setup>['recommend'],
      during: () => Promise<unknown> = async () => {}
    ) => {
      let now = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => now);
      recommend.mockImplementation(async () => {
        now += 11 * 1000;
        await during();
        return ['Buffer'];
      });
    };
    const FIVE = [1, 2, 3, 4, 5].map((n) => `Question ${n}?`);

    it('looks up the brands of every answer of a weekly run, however long it takes', async () => {
      const { tracked, sweep, makeDue, runsOf, recommend, answers, reply } =
        setup();
      const tracker = await tracked({ questions: FIVE });
      reply(() => named('Acme beats Buffer.'));
      makeDue(tracker);
      await sweep();
      slowModel(recommend);

      await sweep();

      const run = runsOf(tracker)[1];
      expect(run.status).toBe('done');
      expect(
        answers.filter((a) => a.checkId === run.id).map((a) => a.others)
      ).toEqual(Array(10).fill('["Buffer"]'));
    });

    it('lets no reader close a weekly run while its brands are looked up', async () => {
      const {
        tracked,
        tracking,
        sweep,
        makeDue,
        runsOf,
        recommend,
        service,
        reply,
      } = setup();
      const tracker = await tracked();
      reply(() => named('Acme beats Buffer.'));
      makeDue(tracker);
      await sweep();
      const seen: string[] = [];
      let now = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => now);
      // 30 seconds into the sweep's round the customer opens the check
      recommend.mockImplementationOnce(async () => {
        now += 30 * 1000;
        seen.push(
          (await service.getCheck('org', runsOf(tracker)[1].id)).status
        );
        return ['Buffer'];
      });

      await tracking.collectRuns();

      expect(seen).toEqual(['running']);
      expect(runsOf(tracker)[1].status).toBe('done');
    });

    it('does not run a stopped tracker, or one of a deleted workspace', async () => {
      const { tracked, tracking, sweep, makeDue, deleted, submit } = setup();
      const stopped = await tracked();
      const gone = await tracked({ org: 'other' });
      await tracking.stop('org', stopped.id);
      deleted.add('other');
      makeDue(stopped);
      makeDue(gone);

      await sweep();

      expect(submit).not.toHaveBeenCalled();
    });

    it('still closes the run of a tracker that was stopped', async () => {
      const { tracked, tracking, sweep, makeDue, runsOf } = setup();
      const tracker = await tracked();
      makeDue(tracker);
      await sweep();
      await tracking.stop('org', tracker.id);

      await sweep();

      expect(runsOf(tracker)[1].status).toBe('done');
    });

    it('goes on to the others when one workspace fails', async () => {
      const { tracked, sweep, makeDue, runsOf, service } = setup();
      const broken = await tracked();
      const fine = await tracked({ org: 'other' });
      const credits = service.credits.bind(service);
      jest.spyOn(service, 'credits').mockImplementation(async (org) => {
        if (org === 'org') {
          throw new Error('database down');
        }
        return credits(org);
      });
      makeDue(broken);
      makeDue(fine);

      await expect(sweep()).resolves.toBeUndefined();

      expect([runsOf(broken).length, runsOf(fine).length]).toEqual([1, 2]);
    });

    it('does nothing with the switch off or the provider not set up', async () => {
      const { tracked, sweep, makeDue, submit, runsOf } = setup();
      const tracker = await tracked();
      makeDue(tracker);
      delete process.env.POST0_SEO_ENABLED;

      await sweep();

      expect(submit).not.toHaveBeenCalled();
      expect(runsOf(tracker)).toHaveLength(1);

      process.env.POST0_SEO_ENABLED = 'true';
      const unconfigured = setup({ configured: false });
      const due = jest.spyOn(unconfigured.repository, 'getDueTrackers');
      await unconfigured.sweep();
      expect(due).not.toHaveBeenCalled();
    });
  });

  describe('telling the workspace', () => {
    const subjects = (email: jest.Mock) =>
      email.mock.calls.map(([, subject]) => subject);
    // a tracker whose first weekly run has just been started
    const started = async (world: ReturnType<typeof setup>) => {
      const tracker = await world.tracked();
      world.makeDue(tracker);
      await world.sweep();
      return tracker;
    };

    it('sends a finished weekly run once, with what to do', async () => {
      const world = setup();
      await started(world);
      expect(world.email).not.toHaveBeenCalled();

      await world.sweep();
      await world.sweep();

      expect(world.email).toHaveBeenCalledTimes(1);
      const [org, subject, html] = world.email.mock.calls[0];
      expect(org).toBe('org');
      expect(subject).toBe('Your AI score this week: 100% (same as last week)');
      expect(html).toContain('Write a post about prices');
      expect(world.bell.mock.calls).toEqual([
        ['org', subject, expect.stringContaining(subject)],
      ]);
      expect(world.toDo).toHaveBeenCalledTimes(1);
    });

    it('asks the model for no list when no email will carry it', async () => {
      const world = setup();
      const tracker = await started(world);
      tracker.emailEnabled = false;

      await world.sweep();
      await world.sweep();

      expect(world.bell).toHaveBeenCalledTimes(1);
      expect(world.email).not.toHaveBeenCalled();
      expect(world.toDo).not.toHaveBeenCalled();
    });

    it('calls no question lost for an assistant that gave no answer', async () => {
      const world = setup();
      const [first] = QUESTIONS;
      // only Gemini named them, and this week Gemini shows nothing for it
      world.reply((engine, question) =>
        engine === 'gemini' && question === first ? named() : named('Buffer.')
      );
      await started(world);
      mockLocks.clear();
      await world.tracking.collectRuns();
      world.email.mockClear();
      const tracker = world.trackers[0];
      world.reply((engine, question) =>
        engine === 'gemini' && question === first
          ? { state: 'no_answer', answer: null, citations: [] }
          : named('Buffer.')
      );
      world.makeDue(tracker);
      await world.sweep();
      await world.sweep();

      expect(world.email).toHaveBeenCalledTimes(1);
      expect(world.email.mock.calls[0][2]).not.toContain('Questions you lost');
    });

    it('never sends two when two sweeps report at once', async () => {
      const world = setup();
      await started(world);
      mockLocks.clear();
      await world.tracking.collectRuns();
      mockLocks.clear();
      // as though the first had not sent yet
      world.email.mockClear();
      world.checks[1].reportDue = true;

      await Promise.all([
        world.tracking.collectRuns(),
        world.tracking.collectRuns(),
      ]);

      expect(world.email).toHaveBeenCalledTimes(1);
    });

    it('still sends a run the customer read first, and only once', async () => {
      const world = setup();
      const tracker = await started(world);
      const run = world.runsOf(tracker)[1];
      mockLocks.clear();
      await world.service.getCheck('org', run.id);
      expect(run.status).toBe('done');
      expect(world.email).not.toHaveBeenCalled();

      await world.sweep();
      await world.sweep();

      expect(world.email).toHaveBeenCalledTimes(1);
    });

    it('does not try a failed send again, and goes on the week after', async () => {
      const world = setup();
      const tracker = await started(world);
      world.email.mockRejectedValueOnce(new Error('mail is down'));

      await world.sweep();
      await world.sweep();
      expect(world.email).toHaveBeenCalledTimes(1);

      world.makeDue(tracker);
      await world.sweep();
      await world.sweep();
      expect(world.email).toHaveBeenCalledTimes(2);
      expect(world.runsOf(tracker)).toHaveLength(3);
    });

    it('waits for a list that a reader is making', async () => {
      const world = setup();
      const tracker = await started(world);
      const run = world.runsOf(tracker)[1];
      mockLocks.clear();
      mockLocks.set(`seoTodos:${run.id}`, Date.now() + 30_000);

      await world.tracking.collectRuns();
      expect(world.email).not.toHaveBeenCalled();

      mockLocks.clear();
      await world.tracking.collectRuns();
      expect(world.email).toHaveBeenCalledTimes(1);
      expect(world.email.mock.calls[0][2]).toContain(
        'Write a post about prices'
      );
    });

    it('sends without the list when the model fails', async () => {
      const world = setup();
      world.toDo.mockRejectedValue(new Error('down'));
      await started(world);

      await world.sweep();

      expect(world.email).toHaveBeenCalledTimes(1);
      expect(world.email.mock.calls[0][2]).not.toContain('What to do next');
    });

    it('says plainly that a week failed', async () => {
      const world = setup();
      const tracker = await world.tracked();
      world.makeDue(tracker);
      world.reply(() => ({ state: 'failed', answer: null, citations: [] }));

      await world.sweep();
      await world.sweep();

      expect(subjects(world.email)).toEqual([
        'We could not check your AI score this week',
      ]);
    });

    it('keeps the bell and sends no email once the switch is off', async () => {
      const world = setup();
      const tracker = await started(world);

      expect(
        await world.tracking.setEmail('org', tracker.id, {
          emailEnabled: false,
        })
      ).toEqual({ id: tracker.id });
      await world.sweep();

      expect(world.email).not.toHaveBeenCalled();
      expect(world.bell).toHaveBeenCalledTimes(1);
      expect((await world.view()).emailEnabled).toBe(false);
    });

    it('changes the switch of its own workspace only', async () => {
      const world = setup();
      const tracker = await world.tracked();
      const off = { emailEnabled: false };

      await expect(
        world.tracking.setEmail('other', tracker.id, off)
      ).rejects.toMatchObject(status(404));
      delete process.env.POST0_SEO_ENABLED;
      await expect(
        world.tracking.setEmail('org', tracker.id, off)
      ).rejects.toMatchObject(status(404));
      expect(tracker.emailEnabled).toBe(true);
    });

    it('says nothing with the switch off', async () => {
      const world = setup();
      await started(world);
      delete process.env.POST0_SEO_ENABLED;

      await world.sweep();

      expect(world.email).not.toHaveBeenCalled();
      expect(world.bell).not.toHaveBeenCalled();
    });

    it('says nothing about a tracker that was stopped, or an old run', async () => {
      const world = setup();
      const tracker = await started(world);
      const run = world.runsOf(tracker)[1];
      mockLocks.clear();
      await world.service.getCheck('org', run.id);

      run.createdAt = inDays(-8).toDate();
      await world.sweep();
      run.createdAt = new Date();
      await world.tracking.stop('org', tracker.id);
      await world.sweep();

      expect(world.email).not.toHaveBeenCalled();
      expect(world.bell).not.toHaveBeenCalled();
    });

    it('says once that it paused, not at every look after', async () => {
      const world = setup();
      const tracker = await world.tracked();
      // 3 left of 300, a run needs 4
      world.spend(293);
      world.makeDue(tracker);

      await world.sweep();
      world.anHourLater();
      await world.sweep();
      world.anHourLater();
      await world.sweep();

      expect(subjects(world.email)).toEqual(['Your weekly AI check is paused']);
      expect(world.email.mock.calls[0][2]).toContain(
        'A week uses up to 4 credits and you have 3.'
      );
      expect(world.bell).toHaveBeenCalledTimes(1);
    });

    it('says so again the next time it pauses', async () => {
      const world = setup();
      const tracker = await world.tracked();
      world.spend(293);
      world.makeDue(tracker);
      await world.sweep();

      world.unspend();
      world.anHourLater();
      await world.sweep();
      await world.sweep();
      world.spend(289);
      world.makeDue(tracker);
      await world.sweep();

      expect(
        subjects(world.email).filter((p) => p.includes('paused'))
      ).toHaveLength(2);
    });

    it('sends no paused email once the switch is off', async () => {
      const world = setup();
      const tracker = await world.tracked();
      await world.tracking.setEmail('org', tracker.id, {
        emailEnabled: false,
      });
      world.spend(293);
      world.makeDue(tracker);

      await world.sweep();

      expect(world.email).not.toHaveBeenCalled();
      expect(world.bell).toHaveBeenCalledTimes(1);
    });
  });

  describe('with weekly rank tracking', () => {
    const week: RankWeek = {
      domain: 'acme.com',
      place: 'United States (English)',
      depth: 30,
      nextRunAt: inDays(7).toISOString(),
      latest: {
        lookupId: 'lookup-1',
        status: 'done',
        date: new Date().toISOString(),
      },
      rows: [
        {
          keyword: 'post scheduler',
          change: 'up',
          current: {
            date: new Date().toISOString(),
            status: 'ranked',
            position: 3,
            url: null,
          },
          previous: {
            date: inDays(-7).toISOString(),
            status: 'ranked',
            position: 8,
            url: null,
          },
          history: [],
        },
      ],
    };
    // a due weekly AI check, started but not yet collected
    const started = async () => {
      const env = setup();
      const tracker = await env.tracked();
      env.makeDue(tracker);
      await env.sweep();
      return { ...env, tracker };
    };

    it('updates website numbers after the due rank checks', async () => {
      const env = setup();
      const order: string[] = [];
      env.rank.startDueRuns.mockImplementation(async () => {
        order.push('ranks');
      });
      env.website.startDueRuns.mockImplementation(async () => {
        order.push('website');
      });

      await env.sweep();

      expect(order).toEqual(['ranks', 'website']);
    });

    // the paid checks get the time of the activity first
    it('reads website strength after everything else', async () => {
      const env = setup();
      const order: string[] = [];
      env.rank.startDueRuns.mockImplementation(async () => {
        order.push('ranks');
      });
      env.website.startDueRuns.mockImplementation(async () => {
        order.push('website');
      });
      env.strength.startDueRuns.mockImplementation(async () => {
        order.push('strength');
      });

      await env.sweep();

      expect(order).toEqual(['ranks', 'website', 'strength']);
    });

    it('reads website strength in the same sweep', async () => {
      const env = setup();

      await env.sweep();

      expect(env.strength.startDueRuns).toHaveBeenCalledTimes(1);
    });

    // it is free and comes from another provider, so a search data provider
    // that is not set up must not hold it back
    it('reads website strength with no search data provider set up', async () => {
      const env = setup({ configured: false });

      await env.sweep();

      expect(env.strength.startDueRuns).toHaveBeenCalledTimes(1);
    });

    it('runs the due rank checks after its own, and their reports after its own', async () => {
      const env = await started();
      const after: string[] = [];
      env.rank.startDueRuns.mockImplementation(async () => {
        after.push(`${env.runsOf(env.tracker).length} AI runs`);
      });
      env.rank.reportRuns.mockImplementation(async () => {
        after.push(`${env.email.mock.calls.length} AI emails`);
      });

      await env.sweep();
      env.makeDue(env.tracker);
      await env.sweep();

      expect(after).toEqual([
        '1 AI emails',
        '2 AI runs',
        '1 AI emails',
        '3 AI runs',
      ]);
    });

    it('sends one email, with the rank part in it', async () => {
      const env = await started();
      env.rank.claimForEmail.mockResolvedValue(week);

      await env.sweep();

      expect(env.email).toHaveBeenCalledTimes(1);
      const [, subject, html] = env.email.mock.calls[0];
      expect(subject).toContain('Your AI score this week');
      expect(html).toContain('post scheduler: up from 8 to 3');
      expect(env.bell.mock.calls[0][2]).toContain(
        'Your Google rank this week: 1 up'
      );
      expect(env.rank.claimForEmail).toHaveBeenCalledWith('org');
    });

    it('carries the website numbers of a weekly update', async () => {
      const env = await started();
      env.repository.claimWebsiteReport = async () => ({ count: 1 });
      env.repository.getWebsite = async () => ({
        domain: 'acme.com',
        market: 'us',
      });
      env.repository.getSiteSnapshots = async () => [
        {
          month: new Date('2026-12-01T00:00:00Z'),
          keywords: 112,
          visits: 7,
        },
      ];

      await env.sweep();

      const [, , html] = env.email.mock.calls[0];
      expect(html).toContain('Your website on Google');
      expect(html).toContain('<strong>acme.com</strong> on Google');
    });

    it('takes no rank part with its own email off', async () => {
      const env = await started();
      await env.tracking.setEmail('org', env.tracker.id, {
        emailEnabled: false,
      });

      await env.sweep();

      expect(env.bell).toHaveBeenCalledTimes(1);
      expect(env.rank.claimForEmail).not.toHaveBeenCalled();
    });

    it('waits for a rank check about to run, while its own run is fresh', async () => {
      const env = await started();
      env.rank.dueSoon.mockResolvedValue(true);

      await env.sweep();
      expect(env.email).not.toHaveBeenCalled();

      for (const check of env.runsOf(env.tracker)) {
        check.createdAt = dayjs().subtract(61, 'minute').toDate();
      }
      await env.sweep();
      expect(env.email).toHaveBeenCalledTimes(1);
    });
  });

  describe('held to a list of workspaces', () => {
    afterEach(() => {
      delete process.env.POST0_SEO_ORGS;
    });

    // two workspaces with both weekly checks on and due, as they were before the
    // list was set
    const both = async () => {
      const env = setup({ ranking: true });
      const ai = [await env.tracked(), await env.tracked({ org: 'other' })];
      await env.trackRanks();
      await env.trackRanks('other');
      const ranking = env.ranks!.trackers;
      const dueAgain = () => {
        ai.forEach((tracker) => env.makeDue(tracker));
        ranking.forEach((t) => (t.nextRunAt = new Date(Date.now() - 1000)));
      };
      dueAgain();
      env.charge.mockClear();
      env.email.mockClear();
      env.bell.mockClear();
      return { ...env, ai, ranking, dueAgain };
    };
    const workspaces = (mock: jest.Mock, argument: number) => [
      ...new Set(mock.mock.calls.map((call) => call[argument])),
    ];

    // the sweep's due query is handed the list, so this is what each state selects
    it.each([
      [undefined, ['org', 'other']],
      ['', []],
      [' , ', []],
      ['""', []],
      ['garbage', []],
      ['org', ['org']],
      [' other , org ', ['org', 'other']],
    ])('with the list %p, the sweep starts %j', async (list, started) => {
      const env = await both();
      if (list !== undefined) {
        process.env.POST0_SEO_ORGS = list;
      }

      await env.sweep();

      expect(workspaces(env.charge, 1).sort()).toEqual(started);
    });

    it('starts and charges nothing for a workspace off the list', async () => {
      const env = await both();
      process.env.POST0_SEO_ORGS = 'org';

      await env.sweep();

      expect(workspaces(env.charge, 1)).toEqual(['org']);
      expect(env.runsOf(env.ai[0])).toHaveLength(2);
      expect(env.runsOf(env.ai[1])).toHaveLength(1);
      // left as it was, to run when the workspace is let in
      for (const tracker of [env.ai[1], env.ranking[1]]) {
        expect(tracker.pausedReason).toBeFalsy();
        expect(+tracker.nextRunAt).toBeLessThan(Date.now());
      }
    });

    it('neither collects nor tells of runs started before the list left a workspace out', async () => {
      const env = await both();
      await env.sweep();
      expect(workspaces(env.charge, 1)).toEqual(['org', 'other']);
      process.env.POST0_SEO_ORGS = 'org';

      await env.sweep();
      await env.sweep();

      expect(workspaces(env.email, 0)).toEqual(['org']);
      expect(workspaces(env.bell, 0)).toEqual(['org']);
      expect(env.runsOf(env.ai[0]).at(-1).status).toBe('done');
      expect(env.runsOf(env.ai[1]).at(-1).status).toBe('running');
    });

    it('does not look again at what the credits paused', async () => {
      const env = await both();
      env.spend(10000, 'other');
      await env.sweep();
      expect(env.ai[1].pausedReason).toBe('credits');
      expect(env.ranking[1].pausedReason).toBe('credits');
      env.unspend();
      env.anHourLater();
      env.ranking.forEach((t) => (t.updatedAt = new Date(0)));
      process.env.POST0_SEO_ORGS = 'org';

      await env.sweep();

      expect(env.ai[1].pausedReason).toBe('credits');
      expect(env.ranking[1].pausedReason).toBe('credits');
    });
  });

  describe('both weekly checks, over two weeks of sweeps', () => {
    const MONDAY = Date.parse('2026-12-07T00:00:00.000Z');
    const at = (day: number, hour: number) =>
      MONDAY + (day * 24 + hour) * 60 * 60 * 1000;
    beforeEach(() => {
      jest.useFakeTimers({
        doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'],
      });
      jest.setSystemTime(at(0, 10));
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    const world = () => {
      const env = setup({ ranking: true });
      const sent: { at: number; subject: string; html: string }[] = [];
      env.email.mockImplementation(async (_, subject, html) => {
        sent.push({ at: Date.now(), subject, html });
        return undefined;
      });
      // the sweep as it runs in production, a cycle every 15 minutes
      const sweepUntil = async (until: number) => {
        while (Date.now() < until) {
          jest.setSystemTime(Date.now() + 15 * 60 * 1000);
          await env.sweep();
        }
      };
      return { ...env, sent, sweepUntil };
    };
    const MOVED = 'post scheduler: up from 8 to 3';

    it('emails the rank result of week 1 in week 1, AI check at 10:00 and rank check at 12:00', async () => {
      const env = world();
      await env.tracked();
      jest.setSystemTime(at(0, 12));
      await env.trackRanks();
      env.places['post scheduler'] = 3;

      await env.sweepUntil(at(8, 0));

      expect(env.sent.filter((e) => e.html.includes(MOVED))).toHaveLength(1);
    });

    it('puts both in one email, week after week, when rank tracking starts after', async () => {
      const env = world();
      await env.tracked();
      jest.setSystemTime(at(0, 12));
      await env.trackRanks();
      env.places['post scheduler'] = 3;

      await env.sweepUntil(at(8, 0));

      expect(env.sent).toHaveLength(1);
      expect(env.sent[0].subject).toContain('AI score');
      expect(env.sent[0].html).toContain(MOVED);

      env.places['post scheduler'] = 2;
      await env.sweepUntil(at(15, 0));

      expect(env.sent).toHaveLength(2);
      expect(env.sent[1].subject).toContain('AI score');
      expect(env.sent[1].html).toContain('post scheduler: up from 3 to 2');
    });

    it('sends the rank result on its own when the AI check is a week away', async () => {
      const env = world();
      jest.setSystemTime(at(0, 12));
      await env.trackRanks();
      env.places['post scheduler'] = 3;
      jest.setSystemTime(at(7, 10));
      await env.tracked();

      await env.sweepUntil(at(8, 0));

      expect(env.sent.map((e) => e.subject)).toEqual([
        'Your Google rank this week: 1 up',
      ]);
    });

    it('keeps one email when the AI answers are slow to come', async () => {
      const env = world();
      // the rank check is tracked a day before the AI check, so it runs first
      await env.trackRanks();
      env.places['post scheduler'] = 3;
      jest.setSystemTime(at(1, 9));
      await env.tracked();
      await env.sweepUntil(at(7, 9));
      env.reply(() => ({ state: 'pending' }));
      await env.sweepUntil(at(8, 9) + 45 * 60 * 1000);
      expect(env.sent).toEqual([]);

      env.reply(() => named());
      await env.sweepUntil(at(8, 12));

      expect(env.sent).toHaveLength(1);
      expect(env.sent[0].subject).toContain('AI score');
      expect(env.sent[0].html).toContain(MOVED);
    });

    it('closes a weekly rank run cut off with its process, and says it was not charged', async () => {
      const env = world();
      await env.trackRanks();
      await env.sweepUntil(at(7, 9));
      // the process dies before the run ends
      jest
        .spyOn(env.repository as any, 'endLookup')
        .mockImplementationOnce(async () => undefined);

      await env.sweepUntil(at(7, 12));

      expect(env.sent.map((e) => e.subject)).toEqual([
        'We could not check your Google rank this week',
      ]);
      // the check the customer ran by hand, and nothing for the one cut off
      expect(env.charges().map((c) => c.credits)).toEqual([2]);
    });

    it('does not keep a rank result back for an AI check that cannot start', async () => {
      const env = world();
      await env.tracked();
      jest.setSystemTime(at(0, 12));
      await env.trackRanks();
      env.places['post scheduler'] = 3;
      env.repository.createRunCheck.mockRejectedValue(new Error('broken'));

      await env.sweepUntil(at(10, 0));

      expect(env.sent.filter((e) => e.html.includes(MOVED))).toHaveLength(1);
    });
  });

  it('shows a week nothing could be asked as a point without a score', async () => {
    const { tracked, sweep, makeDue, submit, view, left } = setup();
    const tracker = await tracked();
    submit.mockRejectedValue(new Error('refused'));
    makeDue(tracker);

    await sweep();

    expect(await left()).toBe(296);
    expect((await view()).history).toEqual([
      expect.objectContaining({
        status: 'done',
        score: expect.objectContaining({ percent: 100 }),
      }),
      expect.objectContaining({ status: 'failed', score: null }),
    ]);
  });

  it('shows the last 12 finished runs, oldest first', async () => {
    const { tracked, view, checks, answers, trackers } = setup();
    const tracker = await tracked({ daysAgo: 100 });
    for (let week = 1; week <= 13; week++) {
      const id = `run-${week}`;
      checks.push({
        id,
        organizationId: 'org',
        trackerId: trackers[0].id,
        status: week === 12 ? 'failed' : 'done',
        createdAt: inDays(-100 + week * 7).toDate(),
      });
      // week 13 is named in one answer of two
      answers.push(
        ...[week < 13, false].map((mentioned, index) => ({
          id: `${id}-${index}`,
          checkId: id,
          question: QUESTIONS[index],
          status: week === 12 ? 'failed' : 'answered',
          brands: JSON.stringify([{ own: true, mentioned }]),
        }))
      );
    }

    const { history } = await view();

    expect(history).toHaveLength(12);
    // the failed week holds its place
    expect(history.map((p) => p.checkId)).toEqual(
      [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((n) => `run-${n}`)
    );
    expect(history[10]).toMatchObject({ status: 'failed', score: null });
    expect(history[11].score).toEqual({
      percent: 0,
      mentioned: 0,
      answered: 2,
    });
    expect(history[0].score).toEqual({
      percent: 50,
      mentioned: 1,
      answered: 2,
    });
    expect(tracker.id).toBe(trackers[0].id);
  });
});
