import { PrismaClient } from '@prisma/client';
import { AiAnswer } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { SubscriptionRepository } from '../subscriptions/subscription.repository';
import { unusedWorkspace } from '../organizations/workspace-content';
import { SeoLookupService } from './seo.lookup.service';
import { SeoRepository } from './seo.repository';
import { SeoService } from './seo.service';

jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    incr: async () => 1,
    expire: async () => 1,
    set: async () => 'OK',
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
const url = process.env.POST0_WORKSPACE_TEST_URL;
const integration =
  url && new URL(url).hostname === '127.0.0.1' ? describe : describe.skip;

integration('SEO in PostgreSQL', () => {
  let db: PrismaClient;
  let repository: SeoRepository;
  let credits: SubscriptionRepository;
  let service: SeoService;
  let lookups: SeoLookupService;
  let answer: AiAnswer;
  let failing: string[] = [];
  // keywords the provider cannot look up
  let unreachable: string[] = [];

  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url });
    const model = { model: db } as never;
    repository = new SeoRepository(model, model, model, model);
    credits = new SubscriptionRepository(model, model, model, model, model);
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
    const subscription = {
      usedCredits: credits.getCreditsFrom.bind(credits),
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
      { listRecommendedBrands: async () => ['Buffer'] } as never
    );
    lookups = new SeoLookupService(
      repository,
      service,
      provider as never,
      subscription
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
      new SeoRepository(model, model, model, {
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
      new SeoRepository(model, model, model, {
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

  it('counts a workspace with a lookup as used', async () => {
    const org = await workspace();
    await running(org);

    expect(
      await db.organization.count({ where: { id: org, ...unusedWorkspace } })
    ).toBe(0);
  });
});
