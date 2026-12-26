import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { PrismaRepository, PrismaService } from '../prisma.service';
import { AgentRunRepository } from './agent-run.repository';
import { AgentRunService } from './agent-run.service';

const mockRedis = new Map<string, string>();
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    get: async (key: string) => mockRedis.get(key) ?? null,
    set: async (key: string, value: string, ...how: unknown[]) => {
      if (how.includes('NX') && mockRedis.has(key)) return null;
      mockRedis.set(key, value);
      return 'OK';
    },
    del: async (key: string) => mockRedis.delete(key),
  },
}));
jest.mock('../integrations/integration.service', () => ({
  IntegrationService: class {},
}));
jest.mock('../posts/posts.service', () => ({ PostsService: class {} }));
jest.mock('@post0/nestjs-libraries/integrations/integration.manager', () => ({
  IntegrationManager: class {},
}));

dayjs.extend(utc);

// Use a disposable, migrated local DB only. Never use the application's DB by default.
const url = process.env.POST0_WORKSPACE_TEST_URL;
const integration =
  url && new URL(url).hostname === '127.0.0.1' ? describe : describe.skip;

const metric = (label: string, ...totals: (string | number)[]) => ({
  label,
  percentageChange: 0,
  data: totals.map((total) => ({ total, date: '2027-01-08' })),
});

integration('the agent run in PostgreSQL', () => {
  let db: PrismaService;
  let service: AgentRunService;
  // what the platform says of the channel and of each post, by post content
  let channelNumbers: jest.Mock;
  let postViews: Record<string, number | Error>;
  const env = process.env;
  const start = dayjs.utc().startOf('day').subtract(2, 'day');

  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url }) as PrismaService;
    const tables = new PrismaRepository(db);
    channelNumbers = jest.fn();
    service = new AgentRunService(
      new AgentRunRepository(tables as never, tables as never, tables as never),
      {
        checkAnalytics: (...args: unknown[]) => channelNumbers(...args),
      } as never,
      {
        checkPostAnalytics: async (_org: string, postId: string) => {
          const { content } = await db.post.findUniqueOrThrow({
            where: { id: postId },
          });
          const views = postViews[content];
          if (views instanceof Error) throw views;
          return views === undefined ? [] : [metric('Views', views)];
        },
      } as never,
      { getSocialIntegration: () => ({ name: 'TikTok' }) } as never
    );
  });
  afterAll(async () => {
    await db.$disconnect();
  });
  beforeEach(() => {
    mockRedis.clear();
    postViews = {};
    channelNumbers
      .mockReset()
      .mockResolvedValue([metric('Followers', 7400, 7523)]);
  });
  afterEach(() => {
    process.env = env;
  });

  const channel = async (data: object = {}) => {
    const org = await db.organization.create({
      data: { name: 'Acorn' },
      select: { id: true },
    });
    const { id } = await db.integration.create({
      data: {
        internalId: randomUUID(),
        organizationId: org.id,
        name: 'Coach Andy',
        providerIdentifier: 'tiktok',
        type: 'social',
        token: 'secret-token',
        ...data,
      },
    });
    return { id, org: org.id };
  };

  const post = (
    made: { id: string; org: string },
    content: string,
    daysAfterStart: number,
    data: object = {}
  ) =>
    db.post.create({
      data: {
        organizationId: made.org,
        integrationId: made.id,
        content,
        group: randomUUID(),
        state: 'PUBLISHED',
        releaseId: 'r',
        releaseURL: `https://tiktok.test/${randomUUID()}`,
        publishDate: start.add(daysAfterStart, 'day').add(1, 'minute').toDate(),
        ...data,
      },
    });

  const setUp = (id: string, from = start) => {
    process.env = {
      ...env,
      POST0_AGENT_PAGE_ENABLED: 'true',
      POST0_AGENT_CHANNEL_ID: id,
      POST0_AGENT_START_DATE: from.format('YYYY-MM-DD'),
    };
  };

  it('is not found while the page is switched off', async () => {
    const made = await channel();
    setUp(made.id);
    process.env.POST0_AGENT_PAGE_ENABLED = 'false';

    await expect(service.getRun()).rejects.toMatchObject({ status: 404 });
    await expect(
      service.saveNote(made.org, { day: 1, text: 'Hello' })
    ).rejects.toMatchObject({ status: 404 });
  });

  it('has no run until a channel and a first day are set', async () => {
    process.env = { ...env, POST0_AGENT_PAGE_ENABLED: 'true' };
    expect(await service.getRun()).toBeNull();

    process.env.POST0_AGENT_CHANNEL_ID = (await channel()).id;
    process.env.POST0_AGENT_START_DATE = 'next week';
    expect(await service.getRun()).toBeNull();
  });

  it('has no run for a channel that was switched off or removed', async () => {
    setUp((await channel({ disabled: true })).id);
    expect(await service.getRun()).toBeNull();
    setUp((await channel({ deletedAt: new Date() })).id);
    expect(await service.getRun()).toBeNull();
  });

  it('counts only what the channel published since the first day', async () => {
    const made = await channel();
    const other = await channel();
    setUp(made.id);
    postViews = {
      '<p>Toss higher</p><p>#tennis</p>': 1200,
      'Bend later': 300,
      old: 9000,
      draft: 9000,
      failed: 9000,
      comment: 9000,
      elsewhere: 9000,
      gone: 9000,
    };
    const first = await post(made, '<p>Toss higher</p><p>#tennis</p>', 0);
    await post(made, 'Bend later', 2);
    await post(made, 'old', -1);
    await post(made, 'draft', 1, { state: 'DRAFT' });
    await post(made, 'failed', 1, { state: 'ERROR', releaseURL: null });
    await post(made, 'comment', 1, { parentPostId: first.id });
    await post(made, 'gone', 1, { deletedAt: new Date() });
    await post(other, 'elsewhere', 1);
    // scheduled by hand as published, for a day that has not come
    await post(made, 'gone', 5);
    // sent to the TikTok inbox and never made public
    await post(made, 'gone', 1, { releaseId: 'missing' });

    const run = await service.getRun();

    expect(run).toEqual({
      account: 'Coach Andy',
      platform: 'TikTok',
      startDate: start.format('YYYY-MM-DD'),
      day: 3,
      totalDays: 30,
      followers: 7523,
      views: 1500,
      postCount: 2,
      notes: [],
      posts: [
        { day: 1, hook: 'Toss higher', views: 1200, url: first.releaseURL },
        { day: 3, hook: 'Bend later', views: 300, url: expect.any(String) },
      ],
    });
    // the page never gets the channel's token or its workspace
    expect(JSON.stringify(run)).not.toContain('secret-token');
    expect(JSON.stringify(run)).not.toContain(made.org);
  });

  it('leaves out a number the platform does not give, and keeps the page', async () => {
    const made = await channel();
    setUp(made.id);
    channelNumbers.mockRejectedValue(new Error('Platform is down'));
    postViews = { 'No answer': new Error('Platform is down') };
    await post(made, 'No answer', 0);
    await post(made, 'No numbers yet', 1);

    const run = await service.getRun();

    expect(run).toMatchObject({ views: 0, postCount: 2 });
    expect(run).not.toHaveProperty('followers', expect.anything());
    expect(run?.posts.map((made) => made.views)).toEqual([
      undefined,
      undefined,
    ]);
  });

  it('is day 0 before the first day and stops at the last', async () => {
    const made = await channel();
    setUp(made.id, dayjs.utc().add(12, 'day'));
    expect(await service.getRun()).toMatchObject({ day: 0, postCount: 0 });

    mockRedis.clear();
    setUp(made.id, dayjs.utc().subtract(45, 'day'));
    expect(await service.getRun()).toMatchObject({ day: 30 });
  });

  it('asks the platforms once for many visitors', async () => {
    const made = await channel();
    setUp(made.id);

    await service.getRun();
    await service.getRun();

    expect(channelNumbers).toHaveBeenCalledTimes(1);
  });

  it('gives the answer before to visitors who come while it is loaded', async () => {
    const made = await channel();
    setUp(made.id);
    const before = await service.getRun();
    await post(made, 'New post', 0);
    for (const key of mockRedis.keys()) {
      if (key.endsWith(':fresh')) mockRedis.delete(key);
    }
    let answer!: (numbers: unknown[]) => void;
    channelNumbers.mockReturnValue(new Promise((done) => (answer = done)));

    const loading = service.getRun();
    await new Promise((done) => setTimeout(done, 50));
    expect(await service.getRun()).toEqual(before);
    answer([]);

    expect(await loading).toMatchObject({ postCount: 1 });
    expect(await service.getRun()).toMatchObject({ postCount: 1 });
    expect(channelNumbers).toHaveBeenCalledTimes(2);
  });

  it('keeps one note a day, newest first, and shows a new one at once', async () => {
    const made = await channel();
    setUp(made.id);
    await service.getRun();

    await service.saveNote(made.org, { day: 1, text: ' First try ' });
    await service.saveNote(made.org, { day: 4, text: 'Numbers work' });
    await service.saveNote(made.org, { day: 1, text: 'Rewritten' });

    expect((await service.getRun())?.notes).toEqual([
      { day: 4, text: 'Numbers work' },
      { day: 1, text: 'Rewritten' },
    ]);
  });

  it('lets only the workspace of the channel write notes', async () => {
    const made = await channel();
    const stranger = await channel();
    setUp(made.id);

    await expect(
      service.saveNote(stranger.org, { day: 1, text: 'Not mine' })
    ).rejects.toMatchObject({ status: 404 });
    expect((await service.getRun())?.notes).toEqual([]);
  });
});
