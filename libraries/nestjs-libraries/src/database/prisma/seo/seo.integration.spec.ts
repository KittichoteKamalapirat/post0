import { PrismaClient } from '@prisma/client';
import { AiAnswer } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { SubscriptionRepository } from '../subscriptions/subscription.repository';
import { unusedWorkspace } from '../organizations/workspace-content';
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

integration('AI search checks in PostgreSQL', () => {
  let db: PrismaClient;
  let repository: SeoRepository;
  let credits: SubscriptionRepository;
  let service: SeoService;
  let answer: AiAnswer;
  // engines that answer with a failure while the others give `answer`
  let failing: string[] = [];

  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url });
    const model = { model: db } as never;
    repository = new SeoRepository(model, model, model);
    credits = new SubscriptionRepository(model, model, model, model, model);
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
      {
        usedCredits: credits.getCreditsFrom.bind(credits),
        chargeCredits: credits.chargeCredits.bind(credits),
      } as never,
      { enabled: () => false } as never,
      {} as never
    );
    process.env.POST0_SEO_ENABLED = 'true';
  });
  afterAll(async () => {
    delete process.env.POST0_SEO_ENABLED;
    await db.$disconnect();
  });

  beforeEach(() => {
    failing = [];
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
      new SeoRepository(model, model, { model: crashing } as never).endCheck(
        org,
        id,
        { status: 'done', credits: 2 }
      )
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
});
