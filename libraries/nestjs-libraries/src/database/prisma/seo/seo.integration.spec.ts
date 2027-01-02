import { randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { AiAnswer } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { SubscriptionRepository } from '../subscriptions/subscription.repository';
import { unusedWorkspace } from '../organizations/workspace-content';
import { NotificationService } from '../notifications/notification.service';
import { NotificationsRepository } from '../notifications/notifications.repository';
import { OrganizationRepository } from '../organizations/organization.repository';
import { UsersRepository } from '../users/users.repository';
import { SeoLookupService } from './seo.lookup.service';
import { SeoRankTrackerService } from './seo.rank.tracker.service';
import { SeoRepository } from './seo.repository';
import { SeoService } from './seo.service';
import { SeoStrengthRepository } from './seo.strength.repository';
import { SeoStrengthService } from './seo.strength.service';
import { SeoTrackerService } from './seo.tracker.service';
import { SeoWebsiteService } from './seo.website.service';

jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    incr: async () => 1,
    expire: async () => 1,
    set: async () => 'OK',
    get: async (): Promise<null> => null,
    del: async () => 1,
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

// Use a disposable, migrated local DB only. Never use the application's DB by default.
// the service is mocked above for what it pulls in, the ledger is real here
const { SubscriptionService } = jest.requireActual(
  '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service'
);
const url = process.env.POST0_WORKSPACE_TEST_URL;
const integration =
  url && new URL(url).hostname === '127.0.0.1' ? describe : describe.skip;

integration('SEO in PostgreSQL', () => {
  let db: PrismaClient;
  let repository: SeoRepository;
  let credits: SubscriptionRepository;
  let service: SeoService;
  let lookups: SeoLookupService;
  // weekly rank tracking, telling whoever a test names
  let ranking: (notifications?: object) => SeoRankTrackerService;
  // the website's numbers over the same database, with its own provider
  let websites: (provider?: object) => SeoWebsiteService;
  const websiteMonth = (month: string, keywords: number) => ({
    month: new Date(`${month}T00:00:00Z`),
    keywords,
    top3: 1,
    from4To10: 2,
    from11To20: 3,
    from21To100: 4,
    visits: keywords * 2,
  });
  let strengthRepository: SeoStrengthRepository;
  // website strength over the same database, with its own provider
  let strengths: (ahrefs?: object) => SeoStrengthService;
  let answer: AiAnswer;
  let failing: string[] = [];
  // keywords the provider cannot look up
  let unreachable: string[] = [];

  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url });
    const model = { model: db } as never;
    repository = new SeoRepository(
      model,
      model,
      model,
      model,
      model,
      model,
      model,
      model,
      model
    );
    credits = new SubscriptionRepository(
      model,
      model,
      model,
      model,
      model,
      model
    );
    const provider = {
      enabled: () => true,
      keywordIdeas: async (seed: string) => {
        if (unreachable.includes(seed)) {
          throw new Error('down');
        }
        return {
          keywords: [
            {
              keyword: seed,
              volume: 90,
              difficulty: 12,
              intent: 'commercial',
              cpc: null,
            },
          ],
          cost: 0.012,
        };
      },
      googleResults: async (keyword: string) => {
        if (unreachable.includes(keyword)) {
          throw new Error('down');
        }
        return {
          results: [
            {
              position: 3,
              domain: 'acme.com',
              title: 'Acme',
              url: 'https://acme.com/',
            },
          ],
          cost: 0.008,
        };
      },
    };
    const ledger = new SubscriptionService(credits, null!, null!, null!);
    const subscription = {
      usedCredits: credits.getCreditsFrom.bind(credits),
      extraCredits: ledger.extraCredits.bind(ledger),
      chargeCredits: credits.chargeCredits.bind(credits),
    } as never;
    service = new SeoService(
      repository,
      {
        enabled: () => true,
        submitAiAnswer: async (_: string, __: string, tag: string) => ({
          taskId: tag,
          cost: 0.0012,
        }),
        readAiAnswer: async (engine: string) =>
          failing.includes(engine)
            ? { state: 'failed', answer: null, citations: [] }
            : answer,
      } as never,
      subscription,
      { enabled: () => false } as never,
      {
        listRecommendedBrands: async () => ['Buffer'],
        suggestSeoTodos: async () => [],
      } as never
    );
    lookups = new SeoLookupService(
      repository,
      service,
      provider as never,
      subscription
    );
    const google = {
      enabled: () => true,
      websiteHistory: async () => ({
        months: ['2026-10-01', '2026-11-01'].map((month) =>
          websiteMonth(month, 40)
        ),
        cost: 0.1344,
      }),
      websiteNumbers: async () => ({
        months: [websiteMonth('2026-11-01', 55)],
        cost: 0.012,
      }),
      websiteSearches: async () => ({
        searches: [
          { keyword: 'post scheduler', position: 12, volume: 480 },
        ],
        cost: 0.018,
      }),
    } as never;
    websites = (from: object = google) =>
      new SeoWebsiteService(
        repository,
        service,
        new SeoLookupService(repository, service, from as never, subscription),
        from as never
      );
    strengthRepository = new SeoStrengthRepository(model, model, model);
    strengths = (ahrefs: object = { enabled: () => false }) =>
      new SeoStrengthService(
        strengthRepository,
        repository,
        service,
        ahrefs as never
      );
    ranking = (
      notifications = {
        inAppNotification: jest.fn(),
        sendWeeklyScoreEmails: jest.fn(),
      }
    ) =>
      new SeoRankTrackerService(
        repository,
        service,
        lookups,
        provider as never,
        notifications as never,
        websites()
      );
    process.env.POST0_SEO_ENABLED = 'true';
  });
  afterAll(async () => {
    delete process.env.POST0_SEO_ENABLED;
    await db.$disconnect();
  });

  beforeEach(() => {
    failing = [];
    unreachable = [];
  });

  const workspace = async () =>
    (await db.organization.create({ data: { name: 'SEO test' } })).id;

  const charged = (org: string) =>
    db.credits.findMany({
      where: { organizationId: org },
      select: { id: true, credits: true, type: true },
    });

  const create = (org: string) =>
    repository.createCheck(
      org,
      { brand: 'Acme', domain: 'acme.com', competitors: '[]', credits: 3 },
      ['c', 'a', 'b'].map((question) => ({ question, engine: 'chatgpt' }))
    );

  it('keeps the order of the questions and shows them to their workspace only', async () => {
    const org = await workspace();
    const other = await workspace();
    const { id, answers } = await create(org);

    expect(answers.map((a) => a.question)).toEqual(['c', 'a', 'b']);
    expect(
      (await repository.getCheck(org, id))?.answers.map((a) => a.question)
    ).toEqual(['c', 'a', 'b']);
    expect(await repository.getCheck(other, id)).toBeNull();
    expect(await repository.getChecks(other)).toEqual([]);
    expect(await repository.getRunningChecks(other)).toEqual([]);
    expect(await repository.getPendingAnswers(other, id)).toEqual([]);
    expect(await repository.getAnswerStatuses(other, id)).toEqual([]);
  });

  it('changes an answer only while it waits, and only for its workspace', async () => {
    const org = await workspace();
    const other = await workspace();
    const { answers } = await create(org);
    const [{ id }] = answers;

    const stranger = await repository.updatePendingAnswer(other, id, {
      status: 'failed',
    });
    const first = await repository.updatePendingAnswer(org, id, {
      status: 'answered',
      answer: 'first',
    });
    const second = await repository.updatePendingAnswer(org, id, {
      status: 'failed',
      answer: 'second',
    });

    expect([stranger.count, first.count, second.count]).toEqual([0, 1, 0]);
    expect(await db.seoAnswer.findUnique({ where: { id } })).toMatchObject({
      status: 'answered',
      answer: 'first',
    });
  });

  it('keeps the other brands of an answer once, for its own workspace', async () => {
    const org = await workspace();
    const other = await workspace();
    const { answers } = await create(org);
    const [{ id }] = answers;

    const early = await repository.saveOtherBrands(org, id, 'early');
    await repository.updatePendingAnswer(org, id, { status: 'answered' });
    const stranger = await repository.saveOtherBrands(other, id, 'stranger');
    const first = await repository.saveOtherBrands(org, id, 'first');
    const second = await repository.saveOtherBrands(org, id, 'second');

    expect([early.count, stranger.count, first.count, second.count]).toEqual([
      0, 0, 1, 0,
    ]);
    expect(await db.seoAnswer.findUnique({ where: { id } })).toMatchObject({
      others: 'first',
    });
  });

  it('ends a check once, for its own workspace', async () => {
    const org = await workspace();
    const { id } = await create(org);

    await credits.chargeCredits(id, org, 'seo_credits', 3);
    const state = async () => ({
      check: await db.seoCheck.findUnique({
        where: { id },
        select: { status: true, credits: true },
      }),
      charges: (await charged(org)).map((c) => c.credits),
    });

    await repository.endCheck(await workspace(), id, {
      status: 'done',
      credits: 1,
    });
    expect(await state()).toEqual({
      check: { status: 'running', credits: 3 },
      charges: [3],
    });

    await repository.endCheck(org, id, { status: 'done', credits: 1 });
    await repository.endCheck(org, id, {
      status: 'failed',
      error: 'no',
      credits: 0,
    });
    expect(await state()).toEqual({
      check: { status: 'done', credits: 1 },
      charges: [1],
    });
  });

  const body = {
    brand: 'Acme',
    domain: 'acme.com',
    questions: ['Which tool schedules posts?', 'Which one is cheapest?'],
    engines: ['chatgpt' as const, 'gemini' as const],
  };

  it('charges a check once and keeps the charge when it is answered', async () => {
    const org = await workspace();
    answer = { state: 'answered', answer: 'Acme.', citations: [] };

    const { id } = await service.startCheck(org, body);
    const check = await service.getCheck(org, id);

    expect(check.status).toBe('done');
    expect(check.summary.overall).toEqual({ answered: 4, named: 4, cited: 0 });
    expect(await charged(org)).toEqual([
      { id, credits: 4, type: 'seo_credits' },
    ]);
    expect((await service.getChecks(org)).credits.left).toBe(296);
  });

  it('removes the charge when every answer fails', async () => {
    const org = await workspace();
    answer = { state: 'failed', answer: null, citations: [] };

    const { id } = await service.startCheck(org, body);

    expect((await service.getCheck(org, id)).status).toBe('failed');
    expect(await charged(org)).toEqual([]);
  });

  it('charges only the answers that did not fail', async () => {
    const org = await workspace();
    answer = { state: 'answered', answer: 'Acme.', citations: [] };
    failing = ['gemini'];

    const { id } = await service.startCheck(org, body);

    expect((await service.getCheck(org, id)).status).toBe('done');
    expect(await charged(org)).toEqual([
      { id, credits: 2, type: 'seo_credits' },
    ]);
    const { checks, credits: left } = await service.getChecks(org);
    expect(checks[0].credits).toBe(2);
    expect(left.left).toBe(298);
  });

  it('ends a check and settles its charge together, or neither', async () => {
    const org = await workspace();
    answer = { state: 'answered', answer: 'Acme.', citations: [] };
    failing = ['gemini'];
    const { id } = await service.startCheck(org, body);
    const crashing = db.$extends({
      query: {
        credits: {
          updateMany: async () => {
            throw new Error('crash');
          },
        },
      },
    });
    const model = { model: db } as never;

    await expect(
      new SeoRepository(model, model, model, model, model, {
        model: crashing,
      } as never).endCheck(org, id, { status: 'done', credits: 2 })
    ).rejects.toThrow('crash');

    expect(await db.seoCheck.findUnique({ where: { id } })).toMatchObject({
      status: 'running',
      credits: 4,
    });
    expect((await charged(org)).map((c) => c.credits)).toEqual([4]);
    expect((await service.getCheck(org, id)).status).toBe('done');
    expect((await charged(org)).map((c) => c.credits)).toEqual([2]);
  });

  it('counts a workspace with a check as used', async () => {
    const org = await workspace();
    const unused = () =>
      db.organization.count({ where: { id: org, ...unusedWorkspace } });
    expect(await unused()).toBe(1);

    await create(org);

    expect(await unused()).toBe(0);
  });

  const rankCheck = {
    domain: 'acme.com',
    keywords: ['post scheduler', 'social calendar', 'auto poster'],
    market: 'us' as const,
  };

  it('keeps what a keyword search brought and its charge', async () => {
    const org = await workspace();

    const { id } = await lookups.searchKeywords(org, {
      keyword: 'scheduler',
      market: 'us',
    });

    expect(await lookups.getLookup(org, id)).toMatchObject({
      kind: 'keywords',
      status: 'done',
      credits: 5,
      input: { keyword: 'scheduler', market: 'us' },
      result: [{ keyword: 'scheduler', volume: 90 }],
    });
    expect(await charged(org)).toEqual([
      { id, credits: 5, type: 'seo_credits' },
    ]);
    expect(await db.seoLookup.findUnique({ where: { id } })).toMatchObject({
      cost: 0.012,
    });
    expect((await lookups.getLookups(org, 'keywords')).credits.left).toBe(295);
    expect((await lookups.getLookups(org, 'ranks')).lookups).toEqual([]);
  });

  it('charges a rank check for the keywords it could check', async () => {
    const org = await workspace();
    unreachable = ['auto poster'];

    const { id } = await lookups.checkRanks(org, rankCheck);

    expect((await lookups.getLookup(org, id)).status).toBe('done');
    expect(await charged(org)).toEqual([
      { id, credits: 2, type: 'seo_credits' },
    ]);
    expect((await lookups.getLookups(org, 'ranks')).lookups).toEqual([
      expect.objectContaining({ id, credits: 2, delivered: 2, ranked: 2 }),
    ]);
    // counted when the run was saved, so the list need not read the results
    expect(await db.seoLookup.findUnique({ where: { id } })).toMatchObject({
      delivered: 2,
      ranked: 2,
    });
    expect((await repository.getLookups(org, 'ranks'))[0]).not.toHaveProperty(
      'result'
    );
  });

  it('removes the charge of a run that brought nothing', async () => {
    const org = await workspace();
    unreachable = rankCheck.keywords;

    const { id } = await lookups.checkRanks(org, rankCheck);

    expect((await lookups.getLookup(org, id)).status).toBe('failed');
    expect(await charged(org)).toEqual([]);
  });

  const running = async (org: string) => {
    const { id } = await repository.createLookup(org, {
      kind: 'ranks',
      input: '{}',
      credits: 3,
    });
    await credits.chargeCredits(id, org, 'seo_credits', 3);
    return id;
  };

  it('shows and ends a lookup for its own workspace only, and once', async () => {
    const org = await workspace();
    const other = await workspace();
    const id = await running(org);
    const state = async () => ({
      lookup: await db.seoLookup.findUnique({
        where: { id },
        select: { status: true, credits: true },
      }),
      charges: (await charged(org)).map((c) => c.credits),
    });

    expect(await repository.getLookup(other, id)).toBeNull();
    expect(await repository.getLookups(other, 'ranks')).toEqual([]);
    expect(await repository.getRunningLookups(other)).toEqual([]);
    await repository.endLookup(other, id, {
      status: 'done',
      result: '[]',
      delivered: 0,
      ranked: 0,
      credits: 1,
    });
    expect(await state()).toEqual({
      lookup: { status: 'running', credits: 3 },
      charges: [3],
    });

    await repository.endLookup(org, id, {
      status: 'done',
      result: '[]',
      delivered: 0,
      ranked: 0,
      credits: 1,
    });
    await repository.endLookup(org, id, {
      status: 'failed',
      error: 'late',
      credits: 0,
    });
    expect(await state()).toEqual({
      lookup: { status: 'done', credits: 1 },
      charges: [1],
    });
  });

  it('ends a lookup and settles its charge together, or neither', async () => {
    const org = await workspace();
    const id = await running(org);
    const crashing = db.$extends({
      query: {
        credits: {
          deleteMany: async () => {
            throw new Error('crash');
          },
        },
      },
    });
    const model = { model: db } as never;

    await expect(
      new SeoRepository(model, model, model, model, model, {
        model: crashing,
      } as never).endLookup(org, id, {
        status: 'failed',
        error: 'no',
        credits: 0,
      })
    ).rejects.toThrow('crash');

    expect(await db.seoLookup.findUnique({ where: { id } })).toMatchObject({
      status: 'running',
    });
    expect((await charged(org)).map((c) => c.credits)).toEqual([3]);
  });

  it('gives back the credits of a run that was cut off', async () => {
    const org = await workspace();
    const id = await running(org);
    await db.seoLookup.update({
      where: { id },
      data: { createdAt: new Date(Date.now() - 6 * 60 * 1000) },
    });

    const { lookups: list, credits: left } = await lookups.getLookups(
      org,
      'ranks'
    );

    expect(list).toEqual([
      expect.objectContaining({ id, status: 'failed', credits: 0 }),
    ]);
    expect(left.left).toBe(300);
    expect(await charged(org)).toEqual([]);
  });

  const longAgo = (minutes: number) => ({
    createdAt: new Date(Date.now() - minutes * 60 * 1000),
  });
  const longAgoDue = () => ({ nextRunAt: longAgo(1).createdAt });
  const lookedAt = (id: string, minutesAgo: number) =>
    db.seoTracker.update({
      where: { id },
      data: { updatedAt: longAgo(minutesAgo).createdAt },
    });
  const spend = (org: string, amount: number) =>
    credits.chargeCredits(`spent-${org}`, org, 'seo_credits', amount);
  const balance = async (org: string) => (await service.credits(org)).left;

  it('lets an AI check use what a cut-off lookup held', async () => {
    const org = await workspace();
    const id = await running(org);
    await db.seoLookup.update({ where: { id }, data: longAgo(6) });
    // 2 left while the lookup holds its 3, 5 once it is closed
    await spend(org, 295);
    answer = { state: 'answered', answer: 'Acme.', citations: [] };

    await service.startCheck(org, body);

    expect(await db.seoLookup.findUnique({ where: { id } })).toMatchObject({
      status: 'failed',
      credits: 0,
    });
    expect(await balance(org)).toBe(1);
  });

  it('lets a keyword search use what an abandoned AI check held', async () => {
    const org = await workspace();
    answer = { state: 'pending' };
    const { id } = await service.startCheck(org, body);
    await db.seoCheck.update({ where: { id }, data: longAgo(61) });
    await db.seoAnswer.updateMany({
      where: { checkId: id },
      data: longAgo(61),
    });
    // 2 left while the check holds its 4, 6 once it is closed
    await spend(org, 294);

    await lookups.searchKeywords(org, { keyword: 'scheduler', market: 'us' });

    expect(await db.seoCheck.findUnique({ where: { id } })).toMatchObject({
      status: 'failed',
      credits: 0,
    });
    expect(await balance(org)).toBe(1);
  });

  it('spends bought credits after the allowance and counts a checkout once', async () => {
    const org = await workspace();
    const other = await workspace();
    const ledger = new SubscriptionService(credits, null!, null!, null!);
    const purchase = {
      organizationId: org,
      type: 'seo_credits',
      packId: 'seo_small',
      credits: 500,
      amount: 900,
      currency: 'usd',
      stripeSessionId: `cs_${org}`,
      stripePaymentIntentId: `pi_${org}`,
    };
    // 2 left of the 300, an AI check needs 3 more than that
    await spend(org, 298);

    const added = await Promise.all(
      [1, 2, 3, 4, 5].map(() => ledger.addCreditPurchase(purchase))
    );
    expect(added.filter(Boolean)).toHaveLength(1);
    expect(await db.creditPurchase.count({ where: { organizationId: org } }))
      .toBe(1);
    expect(await balance(org)).toBe(502);
    expect(await balance(other)).toBe(300);

    answer = { state: 'answered', answer: 'Acme.', citations: [] };
    failing = ['gemini'];
    const { id } = (await service.startCheck(org, body))!;
    // 4 charged, 2 of them bought, and 2 answers failed: the bought come back
    expect(
      await db.credits.findUnique({
        where: { id },
        select: { credits: true, allowanceCredits: true },
      })
    ).toEqual({ credits: 4, allowanceCredits: 2 });
    await service.getCheck(org, id);
    expect(await balance(org)).toBe(500);

    // half the money back takes half the credits
    await ledger.refundCreditPurchase(`pi_${org}`, 450, 900);
    await ledger.refundCreditPurchase(`pi_${org}`, 450, 900);
    expect(await balance(org)).toBe(250);
    expect(await ledger.getCreditPurchases(other, 'seo_credits')).toEqual([]);
  });

  const tracker = async (org: string, nextRunAt = longAgo(1).createdAt) => {
    const { id: checkId } = await create(org);
    await db.seoCheck.update({
      where: { id: checkId },
      data: { status: 'done' },
    });
    const { id } = await repository.createTracker(
      org,
      {
        brand: 'Acme',
        domain: 'acme.com',
        competitors: '[]',
        questions: body.questions,
        engines: body.engines,
        nextRunAt,
      },
      checkId
    );
    return { id, checkId, due: nextRunAt };
  };
  const claim = (
    org: string,
    { id, due }: { id: string; due: Date },
    next = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  ) =>
    repository.createRunCheck(
      org,
      { trackerId: id, due, next },
      { brand: 'Acme', domain: 'acme.com', competitors: '[]', credits: 1 },
      [{ question: body.questions[0], engine: 'chatgpt' }]
    );
  const runs = (trackerId: string) =>
    db.seoCheck.count({ where: { trackerId } });

  it('gives the run of a due tracker to one of two claimers', async () => {
    const org = await workspace();
    const due = await tracker(org);

    const claimed = await Promise.all([claim(org, due), claim(org, due)]);

    expect(claimed.filter(Boolean)).toHaveLength(1);
    // the check it started from, and the one run
    expect(await runs(due.id)).toBe(2);
    expect(await db.seoCheck.count({ where: { organizationId: org } })).toBe(2);
  });

  it('claims nothing for a stopped or paused tracker, or another workspace', async () => {
    const org = await workspace();
    const due = await tracker(org);

    expect(await claim(await workspace(), due)).toBeUndefined();
    await repository.pauseTracker(org, due.id, due.due);
    expect(await claim(org, due)).toBeUndefined();
    await repository.setTrackerPause(org, due.id, null);
    await repository.stopTracker(org, due.id);
    expect(await claim(org, due)).toBeUndefined();

    expect(await runs(due.id)).toBe(1);
  });

  it('keeps the week owed through a pause, and gives it out once', async () => {
    const org = await workspace();
    const due = await tracker(org);

    await repository.pauseTracker(org, due.id, due.due);
    expect(
      await db.seoTracker.findUnique({ where: { id: due.id } })
    ).toMatchObject({ pausedReason: 'credits', nextRunAt: due.due });
    await repository.setTrackerPause(org, due.id, null);
    const claimed = await Promise.all([claim(org, due), claim(org, due)]);

    expect(claimed.filter(Boolean)).toHaveLength(1);
  });

  it('pauses and resumes a tracker for its own workspace only', async () => {
    const org = await workspace();
    const other = await workspace();
    const due = await tracker(org);
    const reason = async () =>
      (await db.seoTracker.findUnique({ where: { id: due.id } }))?.pausedReason;

    await repository.pauseTracker(other, due.id, due.due);
    expect(await reason()).toBeNull();
    await repository.pauseTracker(org, due.id, due.due);
    await repository.setTrackerPause(other, due.id, null);
    expect(await reason()).toBe('credits');
    await repository.setTrackerPause(org, due.id, null);
    expect(await reason()).toBeNull();
  });

  it('lists the due, paused and running ones of live workspaces', async () => {
    const [org, gone, later] = [
      await workspace(),
      await workspace(),
      await workspace(),
    ];
    const due = await tracker(org);
    const deleted = await tracker(gone);
    await claim(gone, deleted, deleted.due);
    await db.organization.update({
      where: { id: gone },
      data: { deletedAt: new Date() },
    });
    const notYet = await tracker(later, new Date(Date.now() + 60 * 60 * 1000));
    const ids = async (rows: Promise<{ id: string }[]>) =>
      (await rows).map((p) => p.id);
    const mine = [due.id, deleted.id, notYet.id];
    const listed = async (rows: Promise<{ id: string }[]>) =>
      (await ids(rows)).filter((id) => mine.includes(id));

    expect(await listed(repository.getDueTrackers(1000))).toEqual([due.id]);
    expect(await listed(repository.getPausedTrackers(1000))).toEqual([]);
    await repository.pauseTracker(org, due.id, due.due);
    expect(await listed(repository.getDueTrackers(1000))).toEqual([]);
    await lookedAt(due.id, 61);
    expect(await listed(repository.getPausedTrackers(1000))).toEqual([due.id]);
    expect(
      (await repository.getRunningTrackerChecks(1000)).filter(
        (c) => c.organizationId === gone
      )
    ).toEqual([]);
  });

  // an empty list of workspaces selects nobody, unlike no list
  it('sweeps nothing for any workspace with an empty list', async () => {
    const org = await workspace();
    const due = await tracker(org);
    const found = async (orgs?: string[]) =>
      (await repository.getDueTrackers(1000, orgs)).some((t) => t.id === due.id);

    expect(await found()).toBe(true);
    expect(await found([org])).toBe(true);
    expect(await found([])).toBe(false);

    for (const sweep of [
      repository.getRunningTrackerChecks(1000, []),
      repository.getRunsToReport(1000, []),
      repository.getDueTrackers(1000, []),
      repository.getPausedTrackers(1000, []),
      repository.getDueRankTrackers(1000, []),
      repository.getPausedRankTrackers(1000, []),
      repository.getRunningRankRuns(1000, []),
      repository.getRankRunsToReport(1000, []),
      repository.getDueWebsites(1000, []),
      strengthRepository.getDueSites(new Date(), 1000, []),
    ]) {
      expect(await sweep).toEqual([]);
    }
  });

  it('runs a due tracker once, collects it and charges it once', async () => {
    const org = await workspace();
    answer = { state: 'answered', answer: 'Acme.', citations: [] };
    failing = ['gemini'];
    const { id: checkId } = await service.startCheck(org, body);
    await service.getCheck(org, checkId);
    const provider = { enabled: () => true } as never;
    const notifications = {
      inAppNotification: jest.fn(),
      sendWeeklyScoreEmails: jest.fn(),
    };
    const tracking = new SeoTrackerService(
      repository,
      service,
      provider,
      notifications as never,
      ranking(),
      websites(),
      strengths()
    );
    const { id } = await tracking.start(org, { checkId });
    await db.seoTracker.update({ where: { id }, data: longAgoDue() });

    for (let cycle = 0; cycle < 3; cycle++) {
      await tracking.collectRuns();
      await tracking.startDueRuns();
    }

    const checks = await db.seoCheck.findMany({
      where: { trackerId: id },
      orderBy: { createdAt: 'asc' },
      select: { id: true, status: true, credits: true },
    });
    expect(checks.map((c) => [c.status, c.credits])).toEqual([
      ['done', 2],
      ['done', 2],
    ]);
    expect(await charged(org)).toEqual(
      expect.arrayContaining(
        checks.map((c) => ({ id: c.id, credits: 2, type: 'seo_credits' }))
      )
    );
    expect(await charged(org)).toHaveLength(2);
    expect((await service.getChecks(org)).tracker?.history).toEqual(
      checks.map((c) =>
        expect.objectContaining({
          checkId: c.id,
          score: { percent: 100, mentioned: 2, answered: 2 },
        })
      )
    );
    expect(
      notifications.sendWeeklyScoreEmails.mock.calls.filter(
        ([to]) => to === org
      )
    ).toHaveLength(1);
  });

  const member = async (
    org: string,
    {
      disabled = false,
      ...user
    }: {
      disabled?: boolean;
      activated?: boolean;
      deletedAt?: Date;
      sendWeeklyScoreEmails?: boolean;
    } = {}
  ) => {
    const email = `${randomUUID()}@example.com`;
    await db.userOrganization.create({
      data: {
        disabled,
        organization: { connect: { id: org } },
        user: { create: { email, timezone: 0, ...user } },
      },
    });
    return email;
  };
  // the sweep with the real path from a weekly result to each member's email
  const telling = (send: jest.Mock) => {
    const model = { model: db } as never;
    return new SeoTrackerService(
      repository,
      service,
      { enabled: () => true } as never,
      new NotificationService(
        new NotificationsRepository(model, model),
        { sendEmail: send } as never,
        new OrganizationRepository(model, model, model),
        {} as never
      ),
      ranking(),
      websites(),
      strengths()
    );
  };
  // a weekly run that has ended and that nobody was told about
  const untold = async () => {
    const org = await workspace();
    const run = await claim(org, await tracker(org));
    await repository.endCheck(org, run!.id, { status: 'done', credits: 0 });
    return org;
  };
  const sentTo = (send: jest.Mock, members: string[]) =>
    send.mock.calls.map(([to]) => to).filter((to) => members.includes(to));

  it('emails a weekly result only to members who can still open the workspace', async () => {
    const org = await untold();
    const members = [
      await member(org),
      await member(org, { disabled: true }),
      await member(org, { activated: false }),
      await member(org, { deletedAt: new Date() }),
    ];
    const send = jest.fn();

    await telling(send).collectRuns();

    expect(sentTo(send, members)).toEqual([members[0]]);
  });

  it('emails the paused notice only to members who can still open the workspace', async () => {
    const org = await workspace();
    await tracker(org);
    await db.credits.create({
      data: { organizationId: org, credits: 300, type: 'seo_credits' },
    });
    const members = [
      await member(org),
      await member(org, { disabled: true }),
      await member(org, { sendWeeklyScoreEmails: false }),
    ];
    const send = jest.fn();

    await telling(send).startDueRuns();

    expect(sentTo(send, members)).toEqual([members[0]]);
  });

  it('stops emailing a member who switches their own weekly email off', async () => {
    const org = await untold();
    const members = [await member(org), await member(org)];
    const model = { model: db } as never;
    const users = new UsersRepository(model, model, model);
    const { id } = await db.user.findFirstOrThrow({
      where: { email: members[1] },
    });
    const others = {
      sendSuccessEmails: true,
      sendFailureEmails: true,
      sendStreakEmails: true,
    };
    await users.updateEmailNotifications(id, {
      ...others,
      sendWeeklyScoreEmails: false,
    });
    // a client that does not know the switch leaves it as it is
    await users.updateEmailNotifications(id, others);
    const send = jest.fn();

    await telling(send).collectRuns();

    expect(sentTo(send, members)).toEqual([members[0]]);
    expect(await users.getEmailNotifications(id)).toEqual({
      ...others,
      sendWeeklyScoreEmails: false,
    });
  });

  it('emails the other members when the send to one cannot start', async () => {
    const org = await untold();
    const members = [await member(org), await member(org)];
    const send = jest.fn(async (to: string) => {
      if (to === members[0]) {
        throw new Error('the queue is down');
      }
    });

    await telling(send).collectRuns();

    expect(sentTo(send, members).sort()).toEqual([...members].sort());
  });

  it('owes the report of a weekly run until one claim, once it has ended', async () => {
    const org = await workspace();
    const due = await tracker(org);
    const run = await claim(org, due);
    const owed = async () =>
      (await repository.getRunsToReport(1000)).filter(
        (p) => p.organizationId === org
      );

    expect(await owed()).toEqual([]);
    await repository.endCheck(org, run!.id, { status: 'done', credits: 0 });
    // the check the tracker was started from owes none
    expect(await owed()).toEqual([
      {
        id: run!.id,
        organizationId: org,
        trackerId: due.id,
        createdAt: expect.any(Date),
      },
    ]);
    const stranger = await repository.claimRunReport(
      await workspace(),
      run!.id
    );
    const claims = await Promise.all([
      repository.claimRunReport(org, run!.id),
      repository.claimRunReport(org, run!.id),
    ]);

    expect(stranger.count).toBe(0);
    expect(claims.map((c) => c.count).sort()).toEqual([0, 1]);
    expect(await owed()).toEqual([]);
  });

  it('owes no report for a stopped tracker or a run over a week old', async () => {
    const org = await workspace();
    const due = await tracker(org);
    const run = await claim(org, due);
    await repository.endCheck(org, run!.id, { status: 'done', credits: 0 });
    const owed = async () =>
      (await repository.getRunsToReport(1000)).filter(
        (p) => p.organizationId === org
      );

    await db.seoCheck.update({
      where: { id: run!.id },
      data: { createdAt: longAgo(8 * 24 * 60).createdAt },
    });
    expect(await owed()).toEqual([]);
    await db.seoCheck.update({
      where: { id: run!.id },
      data: { createdAt: new Date() },
    });
    await repository.stopTracker(org, due.id);
    expect(await owed()).toEqual([]);
  });

  it('owes no report for a run that was stopped or starts another weekly check', async () => {
    const org = await workspace();
    const due = await tracker(org);
    const run = (await claim(org, due))!.id;
    await repository.endCheck(org, run, { status: 'done', credits: 0 });
    const owes = async () =>
      (await db.seoCheck.findUniqueOrThrow({ where: { id: run } })).reportDue;

    await repository.stopTracker(await workspace(), due.id);
    expect(await owes()).toBe(true);
    await repository.stopTracker(org, due.id);
    expect(await owes()).toBe(false);

    // one still owing, as a run stopped before this was
    await db.seoCheck.update({ where: { id: run }, data: { reportDue: true } });
    await repository.createTracker(
      org,
      {
        brand: 'Acme',
        domain: 'acme.com',
        competitors: '[]',
        questions: body.questions,
        engines: body.engines,
        nextRunAt: new Date(),
      },
      run
    );
    expect(await owes()).toBe(false);
  });

  it('counts a try at a to-do list up to the cap and keeps one list', async () => {
    const org = await workspace();
    const other = await workspace();
    const { id } = await create(org);
    const tries = async (workspaceId = org) =>
      (await repository.claimTodoTry(workspaceId, id, 2)).count;

    expect(await tries()).toBe(0);
    await db.seoCheck.update({ where: { id }, data: { status: 'done' } });
    expect(await tries(other)).toBe(0);
    expect([await tries(), await tries(), await tries()]).toEqual([1, 1, 0]);

    expect((await repository.saveTodos(other, id, '[1]')).count).toBe(0);
    await repository.saveTodos(org, id, '[2]');
    await repository.saveTodos(org, id, '[3]');
    expect(await repository.getTodoState(org, id)).toEqual({
      status: 'done',
      todos: '[2]',
      todoTries: 2,
    });
    expect(await repository.getTodoState(other, id)).toBeNull();
  });

  it('changes the email switch of its own workspace only', async () => {
    const org = await workspace();
    const due = await tracker(org);
    const on = async () =>
      (await repository.getTracker(org))?.emailEnabled;
    // updatedAt says when a paused one was last looked at
    const { createdAt: looked } = longAgo(90);
    const where = { id: due.id };
    await db.seoTracker.update({ where, data: { updatedAt: looked } });

    expect(await on()).toBe(true);
    await repository.setTrackerEmail(await workspace(), due.id, false);
    expect(await on()).toBe(true);
    await repository.setTrackerEmail(org, due.id, false);
    expect(await on()).toBe(false);
    expect(await db.seoTracker.findUniqueOrThrow({ where })).toMatchObject({
      updatedAt: looked,
    });
  });

  it('scores the history on the tracked questions only', async () => {
    const org = await workspace();
    const { id: checkId, answers } = await create(org);
    // the check asked c, a and b, and is named in b only
    for (const { id, question } of answers) {
      await repository.updatePendingAnswer(org, id, {
        status: 'answered',
        brands: JSON.stringify([{ own: true, mentioned: question === 'b' }]),
      });
    }
    await db.seoCheck.update({
      where: { id: checkId },
      data: { status: 'done' },
    });
    await repository.createTracker(
      org,
      {
        brand: 'Acme',
        domain: 'acme.com',
        competitors: '[]',
        questions: ['c', 'a'],
        engines: ['chatgpt'],
        nextRunAt: new Date(Date.now() + 60 * 60 * 1000),
      },
      checkId
    );

    expect((await service.getChecks(org)).tracker?.history).toEqual([
      expect.objectContaining({
        score: { percent: 0, mentioned: 0, answered: 2 },
      }),
    ]);
  });

  it('keeps a week that failed in the history, not one still running', async () => {
    const org = await workspace();
    const due = await tracker(org);
    const run = await claim(org, due);
    const history = async () =>
      (await service.getChecks(org)).tracker?.history.map((p) => ({
        checkId: p.checkId,
        status: p.status,
        score: p.score,
      }));
    const first = { checkId: due.checkId, status: 'done', score: null };

    expect(await history()).toEqual([first]);
    await repository.endCheck(org, run!.id, {
      status: 'failed',
      error: 'No assistant could answer this time.',
      credits: 0,
    });

    expect(await history()).toEqual([
      first,
      { checkId: run!.id, status: 'failed', score: null },
    ]);
  });

  it('lists a paused tracker an hour after it was last looked at', async () => {
    const org = await workspace();
    const due = await tracker(org);
    const listed = async () =>
      (await repository.getPausedTrackers(1000)).some((p) => p.id === due.id);

    await repository.pauseTracker(org, due.id, due.due);
    expect(await listed()).toBe(false);
    await lookedAt(due.id, 59);
    expect(await listed()).toBe(false);
    await lookedAt(due.id, 61);
    expect(await listed()).toBe(true);
    // writing the same reason again is a look
    await repository.setTrackerPause(org, due.id, 'credits');
    expect(await listed()).toBe(false);
  });

  it('counts a workspace with a lookup as used', async () => {
    const org = await workspace();
    await running(org);

    expect(
      await db.organization.count({ where: { id: org, ...unusedWorkspace } })
    ).toBe(0);
  });

  it('counts a workspace that only has rank tracking as used', async () => {
    const org = await workspace();
    await db.seoRankTracker.create({
      data: {
        organizationId: org,
        domain: 'acme.com',
        market: 'us',
        keywords: ['post scheduler'],
        nextRunAt: new Date(),
      },
    });

    expect(
      await db.organization.count({ where: { id: org, ...unusedWorkspace } })
    ).toBe(0);
  });

  describe('weekly rank tracking', () => {
    const watched = ['post scheduler', 'social calendar'];
    const input = JSON.stringify({
      domain: 'acme.com',
      keywords: watched,
      market: 'us',
    });
    const nextWeek = () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    // a finished rank check of the workspace
    const checked = async (org: string, status = 'done') => {
      const { id } = await repository.createLookup(org, {
        kind: 'ranks',
        input,
        credits: 2,
      });
      await db.seoLookup.update({ where: { id }, data: { status } });
      return id;
    };
    const track = async (org: string, due = longAgo(1).createdAt) => {
      const lookupId = await checked(org);
      const { id } = await repository.createRankTracker(
        org,
        { domain: 'acme.com', market: 'us', keywords: watched, nextRunAt: due },
        lookupId
      );
      return { id, due, lookupId };
    };
    const claim = (
      org: string,
      { id, due }: { id: string; due: Date },
      keywords = watched
    ) =>
      repository.createRunLookup(
        org,
        { trackerId: id, due, next: nextWeek(), keywords },
        { kind: 'ranks', input, credits: 2 }
      );
    // a weekly run that has ended and that nobody was told about
    const ran = async (org: string, tracked: { id: string; due: Date }) => {
      const run = await claim(org, tracked);
      await db.seoLookup.update({
        where: { id: run!.id },
        data: { status: 'done' },
      });
      return run!.id;
    };
    const stored = (id: string) =>
      db.seoRankTracker.findUniqueOrThrow({ where: { id } });

    it('runs a due week once, charges it once and tells of it once', async () => {
      const org = await workspace();
      const notifications = {
        inAppNotification: jest.fn(),
        sendWeeklyScoreEmails: jest.fn(),
      };
      const tracking = ranking(notifications);
      const checkedByHand = await lookups.checkRanks(org, {
        domain: 'acme.com',
        keywords: watched,
        market: 'us',
      });
      const { id } = await tracking.start(org, {
        lookupId: checkedByHand!.id,
      });
      await db.seoRankTracker.update({
        where: { id },
        data: { nextRunAt: longAgo(1).createdAt },
      });

      await Promise.all([tracking.startDueRuns(), tracking.startDueRuns()]);
      await tracking.startDueRuns();
      await tracking.reportRuns();
      await tracking.reportRuns();

      expect((await charged(org)).map((c) => c.credits)).toEqual([2, 2]);
      const told = notifications.sendWeeklyScoreEmails.mock.calls.filter(
        ([to]) => to === org
      );
      expect(told.map(([, subject]) => subject)).toEqual([
        'Your Google rank this week: no change',
      ]);
      expect(
        (await tracking.get(org)).tracker!.rows.map((row) => [
          row.keyword,
          row.change,
          row.history.length,
        ])
      ).toEqual([
        ['post scheduler', 'same', 2],
        ['social calendar', 'same', 2],
      ]);
    });

    it('starts with the check it came from as its first run', async () => {
      const org = await workspace();
      const { id, lookupId } = await track(org);

      expect(await repository.getRankTracker(org)).toMatchObject({
        id,
        domain: 'acme.com',
        market: 'us',
        keywords: watched,
        pausedReason: null,
        emailEnabled: true,
        lookups: [{ id: lookupId, status: 'done', input }],
      });
      expect(
        await db.seoLookup.findUnique({ where: { id: lookupId } })
      ).toMatchObject({ trackerId: id, reportDue: false });
    });

    it('shows and changes a tracker for its own workspace only', async () => {
      const org = await workspace();
      const other = await workspace();
      const tracked = await track(org);
      await ran(org, tracked);
      const before = await stored(tracked.id);
      const theirs = await checked(other);

      expect(await repository.getRankTracker(other)).toBeNull();
      expect(
        (await repository.updateRankTracker(other, tracked.id, {
          keywords: ['stolen'],
        }))!.count
      ).toBe(0);
      expect((await repository.stopRankTracker(other, tracked.id)).count).toBe(
        0
      );
      expect(
        (
          await repository.retrackRankTracker(
            other,
            tracked.id,
            { keywords: ['stolen'], nextRunAt: nextWeek() },
            theirs
          )
        ).count
      ).toBe(0);
      expect((await repository.claimRankReport(other, tracked.id)).count).toBe(
        0
      );
      expect(
        (await repository.pauseRankTracker(other, tracked.id, before.nextRunAt))
          .count
      ).toBe(0);
      expect(
        await claim(other, { id: tracked.id, due: before.nextRunAt })
      ).toBeUndefined();

      expect(await stored(tracked.id)).toEqual(before);
      expect(
        await db.seoLookup.findUnique({ where: { id: theirs } })
      ).toMatchObject({ trackerId: null });
      expect(
        await db.seoLookup.count({ where: { organizationId: other } })
      ).toBe(1);
    });

    it('cannot take the check of another workspace as its first run', async () => {
      const org = await workspace();
      const other = await workspace();
      const theirs = await checked(other);

      await expect(
        repository.createRankTracker(
          org,
          {
            domain: 'acme.com',
            market: 'us',
            keywords: watched,
            nextRunAt: nextWeek(),
          },
          theirs
        )
      ).rejects.toThrow();

      expect(await repository.getRankTracker(org)).toBeNull();
      expect(
        await db.seoLookup.findUnique({ where: { id: theirs } })
      ).toMatchObject({ organizationId: other, trackerId: null });
    });

    it('takes a due run once, however many sweeps try', async () => {
      const org = await workspace();
      const tracked = await track(org);

      const runs = await Promise.all([
        claim(org, tracked),
        claim(org, tracked),
      ]);

      expect(runs.filter(Boolean)).toHaveLength(1);
      expect(
        await db.seoLookup.findMany({
          where: { trackerId: tracked.id, status: 'running' },
          select: { reportDue: true, kind: true, credits: true },
        })
      ).toEqual([{ reportDue: true, kind: 'ranks', credits: 2 }]);
      expect((await stored(tracked.id)).nextRunAt.getTime()).toBeGreaterThan(
        Date.now()
      );
    });

    it('takes no run for keywords that were changed, or a tracker paused or stopped', async () => {
      const [edited, paused, stopped] = [
        await workspace(),
        await workspace(),
        await workspace(),
      ];
      const [a, b, c] = [
        await track(edited),
        await track(paused),
        await track(stopped),
      ];
      await repository.updateRankTracker(edited, a.id, {
        keywords: ['another'],
      });
      await repository.pauseRankTracker(paused, b.id, b.due);
      await repository.stopRankTracker(stopped, c.id);

      expect(await claim(edited, a)).toBeUndefined();
      expect(await claim(paused, b)).toBeUndefined();
      expect(await claim(stopped, c)).toBeUndefined();
    });

    it('lists the due and paused ones of live workspaces', async () => {
      const [org, gone, later] = [
        await workspace(),
        await workspace(),
        await workspace(),
      ];
      const due = await track(org);
      const deleted = await track(gone);
      await db.organization.update({
        where: { id: gone },
        data: { deletedAt: new Date() },
      });
      const notYet = await track(later, nextWeek());
      const mine = [due.id, deleted.id, notYet.id];
      const listed = async (rows: Promise<{ id: string }[]>) =>
        (await rows).map((p) => p.id).filter((id) => mine.includes(id));

      expect(await listed(repository.getDueRankTrackers(1000))).toEqual([
        due.id,
      ]);
      await repository.pauseRankTracker(org, due.id, due.due);
      expect(await listed(repository.getDueRankTrackers(1000))).toEqual([]);
      // one paused a moment ago is not looked at again for an hour
      expect(await listed(repository.getPausedRankTrackers(1000))).toEqual([]);
      await db.seoRankTracker.update({
        where: { id: due.id },
        data: { updatedAt: longAgo(61).createdAt },
      });
      expect(await listed(repository.getPausedRankTrackers(1000))).toEqual([
        due.id,
      ]);
    });

    it('keeps when a paused one was last looked at through a change', async () => {
      const org = await workspace();
      const { id, due } = await track(org);
      await repository.pauseRankTracker(org, id, due);
      const looked = longAgo(30).createdAt;
      await db.seoRankTracker.update({
        where: { id },
        data: { updatedAt: looked },
      });

      await repository.updateRankTracker(org, id, { emailEnabled: false });

      expect(await stored(id)).toMatchObject({
        emailEnabled: false,
        updatedAt: looked,
      });
    });

    it('starts over from a newer check of the same site, unpaused', async () => {
      const org = await workspace();
      const tracked = await track(org);
      await repository.pauseRankTracker(org, tracked.id, tracked.due);
      const lookupId = await checked(org);
      const nextRunAt = nextWeek();

      await repository.retrackRankTracker(
        org,
        tracked.id,
        { keywords: ['post scheduler'], nextRunAt },
        lookupId
      );

      expect(await repository.getRankTracker(org)).toMatchObject({
        id: tracked.id,
        keywords: ['post scheduler'],
        nextRunAt,
        pausedReason: null,
        lookups: [{ id: lookupId }, { id: tracked.lookupId }],
      });
    });

    const owed = async (org: string) =>
      (await repository.getRankRunsToReport(1000)).filter(
        (p) => p.organizationId === org
      );

    it('owes the report of a weekly run until one claim, once it has ended', async () => {
      const org = await workspace();
      const tracked = await track(org);
      const run = await claim(org, tracked);

      expect(await owed(org)).toEqual([]);
      await db.seoLookup.update({
        where: { id: run!.id },
        data: { status: 'failed' },
      });
      expect(await owed(org)).toEqual([
        { organizationId: org, trackerId: tracked.id },
      ]);
      const claims = await Promise.all([
        repository.claimRankReport(org, tracked.id),
        repository.claimRankReport(org, tracked.id),
      ]);

      expect(claims.map((c) => c.count).sort()).toEqual([0, 1]);
      expect(await owed(org)).toEqual([]);
    });

    it('owes no rank report for a weekly website update', async () => {
      const org = await workspace();
      const tracked = await track(org);
      await db.seoLookup.create({
        data: {
          organizationId: org,
          kind: 'website',
          input: '{}',
          credits: 2,
          status: 'done',
          reportDue: true,
        },
      });

      expect(await owed(org)).toEqual([]);

      // and it does not stand in the way of the rank run that is owed
      await ran(org, tracked);
      expect(await owed(org)).toEqual([
        { organizationId: org, trackerId: tracked.id },
      ]);
    });

    it('owes no report for stopped tracking or a run over two weeks old', async () => {
      const org = await workspace();
      const tracked = await track(org);
      const id = await ran(org, tracked);
      await db.seoLookup.update({
        where: { id },
        data: { createdAt: longAgo(15 * 24 * 60).createdAt },
      });
      expect(await owed(org)).toEqual([]);
      await db.seoLookup.update({
        where: { id },
        data: { createdAt: longAgo(13 * 24 * 60).createdAt },
      });
      expect(await owed(org)).toHaveLength(1);

      await repository.stopRankTracker(org, tracked.id);

      expect(await owed(org)).toEqual([]);
    });

    it('pushes back only a run that is still due, of its own workspace', async () => {
      const [org, other] = [await workspace(), await workspace()];
      const tracked = await track(org);
      const later = nextWeek();
      const postpone = async (from: string) =>
        (
          await repository.postponeRankTracker(
            from,
            tracked.id,
            tracked.due,
            later
          )
        ).count;

      expect(await postpone(other)).toBe(0);
      await repository.pauseRankTracker(org, tracked.id, tracked.due);
      expect(await postpone(org)).toBe(0);
      await repository.setRankTrackerPause(org, tracked.id, null);
      expect(await postpone(org)).toBe(1);
      expect((await stored(tracked.id)).nextRunAt).toEqual(later);
      // it was moved, so it is no longer the run that was read
      expect(await postpone(org)).toBe(0);
    });

    it('moves a paused one that was looked at to the back of the line', async () => {
      const [first, second] = [await workspace(), await workspace()];
      const ids: string[] = [];
      for (const [org, minutes] of [
        [first, 120],
        [second, 90],
      ] as const) {
        const { id, due } = await track(org);
        await repository.pauseRankTracker(org, id, due);
        await db.seoRankTracker.update({
          where: { id },
          data: { updatedAt: longAgo(minutes).createdAt },
        });
        ids.push(id);
      }
      const inLine = async () =>
        (await repository.getPausedRankTrackers(1000))
          .map((p) => p.id)
          .filter((id) => ids.includes(id));

      expect(await inLine()).toEqual(ids);
      // still without the credits
      await repository.setRankTrackerPause(first, ids[0], 'credits');
      expect(await inLine()).toEqual([ids[1]]);
    });

    it('reads the newest of two live trackers of a workspace', async () => {
      const org = await workspace();
      const row = {
        organizationId: org,
        domain: 'acme.com',
        market: 'us',
        keywords: watched,
        nextRunAt: nextWeek(),
      };
      await db.seoRankTracker.create({
        data: { ...row, createdAt: longAgo(60).createdAt },
      });
      const newest = await db.seoRankTracker.create({ data: row });

      expect((await repository.getRankTracker(org))!.id).toBe(newest.id);
    });

    it('lists the weekly runs that have not ended, of live workspaces', async () => {
      const [org, gone] = [await workspace(), await workspace()];
      // one the customer is running by hand
      await repository.createLookup(org, { kind: 'ranks', input, credits: 2 });
      await claim(org, await track(org));
      await claim(gone, await track(gone));
      await db.organization.update({
        where: { id: gone },
        data: { deletedAt: new Date() },
      });

      expect(
        (await repository.getRunningRankRuns(1000)).filter((p) =>
          [org, gone].includes(p.organizationId)
        )
      ).toEqual([{ organizationId: org }]);
    });

    it('holds a report for the weekly AI email, only while that one is about to go', async () => {
      const org = await workspace();
      const run = await ran(org, await track(org));
      const nextRunAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
      const ai = await db.seoTracker.create({
        data: {
          organizationId: org,
          brand: 'Acme',
          domain: 'acme.com',
          competitors: '[]',
          questions: ['Which tool?'],
          engines: ['chatgpt'],
          nextRunAt,
        },
      });
      const set = (data: object) =>
        db.seoTracker.update({ where: { id: ai.id }, data });

      expect(await owed(org)).toEqual([]);
      for (const off of [
        { pausedReason: 'credits' },
        { emailEnabled: false },
        { deletedAt: new Date() },
      ]) {
        await set(off);
        expect(await owed(org)).toHaveLength(1);
        await set({ pausedReason: null, emailEnabled: true, deletedAt: null });
      }
      await set({ nextRunAt: nextWeek() });
      expect(await owed(org)).toHaveLength(1);
      // the AI check has run and has not told of it yet
      await db.seoCheck.create({
        data: {
          organizationId: org,
          trackerId: ai.id,
          brand: 'Acme',
          domain: 'acme.com',
          competitors: '[]',
          credits: 1,
          reportDue: true,
        },
      });
      expect(await owed(org)).toEqual([]);
      // never for more than two days
      await db.seoLookup.update({
        where: { id: run },
        data: { createdAt: longAgo(49 * 60).createdAt },
      });
      expect(await owed(org)).toHaveLength(1);
      await db.seoLookup.update({
        where: { id: run },
        data: { createdAt: new Date() },
      });
      expect(await owed(org)).toEqual([]);
      // with its own email off there is nothing to hold, only the bell rings
      await db.seoRankTracker.updateMany({
        where: { organizationId: org },
        data: { emailEnabled: false },
      });
      expect(await owed(org)).toHaveLength(1);
    });
  });

  it('keeps one row for advice marked done twice at once', async () => {
    const org = await workspace();
    const save = (value: number) =>
      repository.savePlanDone(org, 'answer:Which tool?', {
        action: '{"kind":"answer"}',
        metric: 'ai_score',
        value,
        valueAt: new Date(),
        doneAt: new Date(),
      });

    await Promise.all([save(20), save(20)]);
    await save(40);

    const rows = await repository.getPlanDone(org, new Date(0));
    expect(rows.map((p) => p.value)).toEqual([40]);
    expect(await repository.getPlanDone(await workspace(), new Date(0))).toEqual(
      []
    );
    expect(
      await db.organization.count({ where: { id: org, ...unusedWorkspace } })
    ).toBe(0);
    await repository.deletePlanDone(org, rows[0].id);
    expect(await repository.getPlanDone(org, new Date(0))).toEqual([]);
  });

  it('stores the visits of a very large website', async () => {
    const org = await workspace();
    const website = websites({
      enabled: () => true,
      websiteNumbers: async () => ({
        months: [
          { ...websiteMonth('2026-11-01', 55), visits: 5_000_000_000 },
        ],
        cost: 0.012,
      }),
      websiteSearches: async () => ({ searches: [], cost: 0.012 }),
    });

    await website.load(org, { domain: 'huge.example', market: 'us' });

    expect((await website.get(org)).points.map((p) => p.visits)).toEqual([
      5_000_000_000,
    ]);
  });

  it('keeps one row a month, and updates the due website of a running tracker once', async () => {
    const [org, other, quiet] = [
      await workspace(),
      await workspace(),
      await workspace(),
    ];
    const website = websites();
    const acme = { domain: 'acme.com', market: 'gb' as const };
    const months = async (id: string) =>
      (await website.get(id)).points.map((p) => [p.month, p.keywords]);

    await website.loadHistory(org, acme);
    await website.load(org, acme);
    expect(await months(org)).toEqual([
      ['2026-10-01T00:00:00.000Z', 40],
      ['2026-11-01T00:00:00.000Z', 55],
    ]);
    expect(
      await db.seoSiteSnapshot.count({ where: { organizationId: org } })
    ).toBe(2);
    expect(await months(other)).toEqual([]);
    expect(
      (await charged(org)).map((p) => p.credits).sort((a, b) => a - b)
    ).toEqual([4, 17]);
    expect(
      await db.seoSiteSnapshot.findFirst({
        where: { organizationId: org, searches: { not: null } },
        select: { month: true },
      })
    ).toEqual({ month: new Date('2026-11-01T00:00:00Z') });

    await website.load(quiet, acme);
    const run = await service.startCheck(org, body);
    await db.seoTracker.create({
      data: {
        organizationId: org,
        brand: 'Acme',
        domain: 'acme.com',
        competitors: '[]',
        questions: ['c'],
        engines: ['chatgpt'],
        nextRunAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        checks: { connect: { id: run.id } },
      },
    });
    // both due, only one has a weekly check running
    await db.seoWebsite.updateMany({
      where: { organizationId: { in: [org, quiet] } },
      data: { nextRunAt: new Date(Date.now() - 1000) },
    });

    await Promise.all([website.startDueRuns(), website.startDueRuns()]);
    await website.startDueRuns();

    // the history, the load, the AI check and the one weekly update
    expect(
      (await charged(org)).map((p) => p.credits).sort((a, b) => a - b)
    ).toEqual([4, 4, 4, 17]);
    expect((await charged(quiet)).map((p) => p.credits)).toEqual([4]);
    expect(
      (await db.seoWebsite.findUnique({
        where: { organizationId: org },
      }))!.nextRunAt!.getTime()
    ).toBeGreaterThan(Date.now() + 6 * 24 * 60 * 60 * 1000);

    // the weekly update is for one email, the loads that were pressed for none
    expect((await repository.claimWebsiteReport(other)).count).toBe(0);
    expect((await repository.claimWebsiteReport(quiet)).count).toBe(0);
    expect((await repository.claimWebsiteReport(org)).count).toBe(1);
    expect((await repository.claimWebsiteReport(org)).count).toBe(0);
  });

  // a fake provider that gives every website the same number
  const rated = (rating: () => number) => ({
    enabled: () => true,
    domainRatings: jest.fn(
      async (domains: string[]) =>
        new Map(domains.map((domain) => [domain, rating()]))
    ),
  });
  const strengthRows = (org: string) =>
    db.seoStrengthReading.findMany({
      where: { organizationId: org },
      orderBy: [{ domain: 'asc' }, { day: 'asc' }],
      select: { domain: true, rating: true },
    });

  it('keeps website strength once a day, and removes it with the website', async () => {
    const org = await workspace();
    const other = await workspace();
    let rating = 17.5;
    const ahrefs = rated(() => rating);
    const strength = strengths(ahrefs);

    await strength.add(org, { domain: 'one.example' });
    await strength.add(other, { domain: 'one.example' });
    await strength.add(org, { domain: 'two.example' });
    // adding it again neither asks again nor adds a second one
    await strength.add(org, { domain: 'one.example' });
    expect(ahrefs.domainRatings).toHaveBeenCalledTimes(3);

    // a second reading the same day replaces the first
    rating = 19;
    await strengthRepository.saveReading(org, 'one.example', 19, new Date());
    expect(await strengthRows(org)).toEqual([
      { domain: 'one.example', rating: 19 },
      { domain: 'two.example', rating: 17.5 },
    ]);
    expect(await strengthRows(other)).toEqual([
      { domain: 'one.example', rating: 17.5 },
    ]);

    await expect(
      strength.remove(other, { domain: 'two.example' })
    ).rejects.toMatchObject({ status: 404 });
    await strength.remove(org, { domain: 'one.example' });

    expect(await strengthRows(org)).toEqual([
      { domain: 'two.example', rating: 17.5 },
    ]);
    expect(await strengthRows(other)).toHaveLength(1);
    // nothing comes back for a website that was removed while it was asked
    await strengthRepository.saveReading(org, 'one.example', 20, new Date());
    expect(await strengthRows(org)).toHaveLength(1);
  });

  it('asks about a due website once, and not again the same day', async () => {
    const org = await workspace();
    const other = await workspace();
    const gone = await workspace();
    const domain = `${randomUUID()}.example`;
    for (const id of [org, other, gone]) {
      await strengthRepository.addSite(id, domain);
    }
    await db.organization.update({
      where: { id: gone },
      data: { deletedAt: new Date() },
    });
    const ahrefs = rated(() => 12);
    const strength = strengths(ahrefs);

    await strength.startDueRuns();
    await strength.startDueRuns();

    const asked = ahrefs.domainRatings.mock.calls.flatMap(([d]) => d);
    expect(asked.filter((d) => d === domain)).toHaveLength(1);
    expect(await strengthRows(org)).toEqual([{ domain, rating: 12 }]);
    expect(await strengthRows(other)).toEqual([{ domain, rating: 12 }]);
    expect(await strengthRows(gone)).toEqual([]);
    expect(
      await db.organization.count({ where: { id: org, ...unusedWorkspace } })
    ).toBe(0);
  });
});
