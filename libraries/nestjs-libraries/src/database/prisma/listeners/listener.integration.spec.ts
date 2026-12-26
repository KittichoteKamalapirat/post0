import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { PrismaService } from '../prisma.service';
import { IntegrationRepository } from '../integrations/integration.repository';
import { isWorkspaceEmpty } from '../organizations/workspace-content';
import { WebSearchSource } from '../../../listening/sources/web-search.source';
import { ListenerRepository } from './listener.repository';
import { ListenerService } from './listener.service';

jest.mock('../subscriptions/subscription.service', () => ({
  SubscriptionService: class {},
}));
jest.mock('@post0/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: {
    createStorage: () => ({ removeOrganizationFiles: jest.fn() }),
  },
}));

dayjs.extend(utc);

// Use a disposable, migrated local DB only. Never use the application's DB by default.
const url = process.env.POST0_WORKSPACE_TEST_URL;
const integration =
  url && new URL(url).hostname === '127.0.0.1' ? describe : describe.skip;

const post = (id: string) => `https://www.reddit.com/r/cooking/comments/${id}`;
const conversation = (id: string) => ({
  url: post(id),
  title: `Title ${id}`,
  snippet: 'Snippet',
});

const values = (name = 'Cooks') => ({
  name,
  description: 'People stuck on what to cook',
  questions: ['plan meals', 'quick dinner'],
  active: true,
});

integration('listening in PostgreSQL', () => {
  let db: PrismaService;
  let repository: ListenerRepository;
  let service: ListenerService;
  let asked: Record<string, string[]>;
  const search = jest.fn(async (question: string) =>
    (asked[question] ?? []).map(conversation)
  );
  const score = jest.fn(
    async (_description: string, items: { title: string }[]) =>
      new Map(
        items.map((item, index) => [
          index,
          item.title === 'Title weak'
            ? { score: 20, idea: null as string | null }
            : { score: 90, idea: `Answer ${item.title}` },
        ])
      )
  );
  const env = process.env;
  const day = () => dayjs.utc().format('YYYY-MM-DD');

  const serviceWith = (source: object) =>
    new ListenerService(
      repository,
      {
        getSources: () => [source],
        nameOf: () => 'Reddit and Quora',
      } as never,
      { scoreConversations: score } as never,
      { planTier: async () => 'PRO' } as never,
      { getSubscriptionByOrganizationId: async () => null as null } as never,
      {
        client: {
          getRawClient: () => ({ workflow: { start: async () => undefined } }),
        },
      } as never
    );

  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url }) as PrismaService;
    repository = new ListenerRepository(db);
    service = serviceWith({ identifier: 'web', search });
  });
  afterAll(async () => {
    await db.$disconnect();
  });
  beforeEach(() => {
    process.env = { ...env, POST0_LISTENING_ENABLED: 'true' };
    asked = { 'plan meals': ['a', 'weak'], 'quick dinner': ['a', 'b'] };
    search.mockClear();
    score.mockClear();
  });
  afterEach(() => {
    process.env = env;
  });

  const workspace = async () =>
    (
      await db.organization.create({
        data: { name: 'My workspace' },
        select: { id: true },
      })
    ).id;

  const listener = async (orgId: string, name = 'Cooks') =>
    (await repository.create(orgId, values(name), 2))!;

  const runOf = (listenerId: string) =>
    db.listenerRun.findFirstOrThrow({ where: { listenerId } });

  // the day's run of a listener, with the daily limit out of the way
  const openRun = async (listenerId: string, runDay: string) => {
    const { organizationId } = await db.listener.findUniqueOrThrow({
      where: { id: listenerId },
      select: { organizationId: true },
    });
    return (await repository.openRun(organizationId, listenerId, runDay, 100))!;
  };

  const items = (listenerId: string) =>
    db.listenerItem.findMany({
      where: { listenerId },
      orderBy: { url: 'asc' },
    });

  it('reads a conversation once, however often the day is run', async () => {
    const orgId = await workspace();
    const created = await service.create(orgId, values());
    expect(created.lastRun).toMatchObject({ running: true, found: 0 });
    const run = await runOf(created.id);

    await service.run(run.id);
    await service.run(run.id);
    const again = await service.runNow(orgId, created.id);

    expect(again).toMatchObject({
      running: false,
      found: 3,
      error: null,
      unavailable: [],
    });
    expect(search).toHaveBeenCalledTimes(2);
    expect(score).toHaveBeenCalledTimes(1);
    expect(score.mock.calls[0][1]).toHaveLength(3);
    expect(
      (await items(created.id)).map((row) => [row.url, row.score, row.idea])
    ).toEqual([
      [post('a'), 90, 'Answer Title a'],
      [post('b'), 90, 'Answer Title b'],
      [post('weak'), 20, null],
    ]);

    const { results, pages } = await service.matches(orgId, {});
    expect(pages).toBe(1);
    expect(results.map((match) => match.url).sort()).toEqual([
      post('a'),
      post('b'),
    ]);
    expect(results[0]).toMatchObject({ site: 'reddit.com', usedAt: null });
  });

  // Postgres refuses half of an emoji and a NUL, and one such string would
  // lose everything the run found
  it('saves text whose length limit falls inside an emoji', async () => {
    const emoji = '\u{1F600}';
    const web = new WebSearchSource([
      {
        isEnabled: () => true,
        search: async () => [
          {
            url: post('emoji'),
            title: 'x'.repeat(299) + emoji,
            snippet: 'y'.repeat(499) + emoji,
          },
        ],
      },
    ]);
    score.mockImplementationOnce(
      async () =>
        new Map([[0, { score: 90, idea: '\u0000' + 'z'.repeat(299) + emoji }]])
    );
    const orgId = await workspace();
    const { id } = await listener(orgId);
    const run = await openRun(id, day());

    await serviceWith(web).run(run.id);

    expect(await items(id)).toMatchObject([
      {
        title: 'x'.repeat(299),
        snippet: 'y'.repeat(499),
        idea: 'z'.repeat(299),
      },
    ]);
    expect((await runOf(id)).error).toBeNull();
  });

  it('asks the model only about what is new the next day', async () => {
    const orgId = await workspace();
    const { id } = await listener(orgId);
    const yesterday = await openRun(id, '2026-12-01');
    await service.run(yesterday.id);
    score.mockClear();
    asked['quick dinner'] = ['a', 'b', 'c'];

    const today = await openRun(id, '2026-12-02');
    await service.run(today.id);

    expect(score).toHaveBeenCalledTimes(1);
    expect(score.mock.calls[0][1].map((item) => item.title)).toEqual([
      'Title c',
    ]);
    const { results } = await service.matches(orgId, {});
    expect(results[0].url).toBe(post('c'));
    expect(results).toHaveLength(3);
  });

  it('lists matches by day, best first, without dismissed or removed ones', async () => {
    const orgId = await workspace();
    const other = await workspace();
    const first = await listener(orgId, 'First');
    const second = await listener(orgId, 'Second');
    const save = async (
      listenerId: string,
      runDay: string,
      scores: Record<string, number>
    ) => {
      const run = await openRun(listenerId, runDay);
      await repository.saveFound(
        { id: run.id, listenerId },
        Object.keys(scores).map((name) => ({
          ...conversation(name),
          source: 'web',
        })),
        []
      );
      const rows = await repository.waiting(listenerId, 25);
      await repository.saveScores(
        rows.map((row) => {
          const value = scores[row.title.replace('Title ', '')];
          return { id: row.id, score: value, idea: value >= 70 ? 'x' : null };
        })
      );
    };
    await save(first.id, '2026-12-01', { old: 99 });
    await save(first.id, '2026-12-02', { low: 71, high: 95, rejected: 10 });
    await save(second.id, '2026-12-02', { middle: 80 });

    const names = async (query: object = {}) =>
      (await service.matches(orgId, query)).results.map((match) =>
        match.url.split('/').pop()
      );
    expect(await names()).toEqual(['high', 'middle', 'low', 'old']);
    expect(await names({ listenerId: second.id })).toEqual(['middle']);

    const [high] = (await service.matches(orgId, {})).results;
    const used = await service.updateMatch(orgId, high.id, { used: true });
    expect(used.usedAt).not.toBeNull();
    await expect(service.updateMatch(orgId, high.id, {})).resolves.toEqual(
      used
    );
    await service.updateMatch(orgId, high.id, { dismissed: true });
    expect(await names()).toEqual(['middle', 'low', 'old']);

    await expect(
      service.updateMatch(other, high.id, { dismissed: false })
    ).rejects.toMatchObject({ status: 404 });
    expect((await service.matches(other, {})).results).toEqual([]);
    expect(
      (await service.matches(other, { listenerId: first.id })).results
    ).toEqual([]);

    await service.remove(orgId, first.id);
    expect(await names()).toEqual(['middle']);
  });

  it('keeps one workspace out of another', async () => {
    const orgId = await workspace();
    const other = await workspace();
    const { id } = await listener(orgId);

    for (const request of [
      () => service.update(other, id, values('Mine now')),
      () => service.remove(other, id),
      () => service.runNow(other, id),
    ]) {
      await expect(request()).rejects.toMatchObject({ status: 404 });
    }
    expect((await service.list(other)).listeners).toEqual([]);
    expect((await service.list(orgId)).listeners[0]).toMatchObject({
      id,
      name: 'Cooks',
      lastRun: null,
    });
  });

  it('gives the last free slot to one of two creates at once', async () => {
    const orgId = await workspace();
    await listener(orgId, 'First');

    const results = await Promise.allSettled([
      service.create(orgId, values('Second')),
      service.create(orgId, values('Third')),
    ]);

    expect(results.filter((one) => one.status === 'fulfilled')).toHaveLength(1);
    const refused = results.find(
      (one) => one.status === 'rejected'
    ) as PromiseRejectedResult;
    // the one the database turned away asks again and finds the limit
    expect(refused.reason.status).toBe(400);
    expect(await db.listener.count({ where: { organizationId: orgId } })).toBe(
      2
    );
    await expect(service.create(orgId, values('Fourth'))).rejects.toMatchObject(
      { status: 400 }
    );
  });

  it('frees the slot of a removed listener', async () => {
    const orgId = await workspace();
    const first = await listener(orgId, 'First');
    await listener(orgId, 'Second');

    await service.remove(orgId, first.id);
    await expect(service.remove(orgId, first.id)).rejects.toMatchObject({
      status: 404,
    });
    await service.create(orgId, values('Third'));

    expect(
      (await service.list(orgId)).listeners.map((one) => one.name)
    ).toEqual(['Second', 'Third']);
  });

  it('opens one run a day, however many ask at once', async () => {
    const orgId = await workspace();
    const { id } = await listener(orgId);

    const runs = await Promise.all(
      Array.from({ length: 8 }, () => repository.openRun(orgId, id, day(), 4))
    );

    expect(new Set(runs.map((run) => run.id)).size).toBe(1);
    expect(await db.listenerRun.count({ where: { listenerId: id } })).toBe(1);
  });

  it('reopens a failed run where it stopped, and leaves a finished one', async () => {
    const orgId = await workspace();
    const { id } = await listener(orgId);
    const run = await openRun(id, day());
    score.mockRejectedValueOnce(new Error('overloaded'));
    await expect(service.run(run.id)).rejects.toThrow('overloaded');
    await service.failRun(run.id);
    expect((await service.list(orgId)).listeners[0].lastRun).toMatchObject({
      running: false,
      error: 'We could not check today. Try again.',
      found: 3,
    });
    search.mockClear();

    await expect(service.runNow(orgId, id)).resolves.toMatchObject({
      running: true,
      error: null,
    });
    await service.run(run.id);

    expect(search).not.toHaveBeenCalled();
    expect((await service.matches(orgId, {})).results).toHaveLength(2);
    await expect(service.runNow(orgId, id)).resolves.toMatchObject({
      running: false,
      error: null,
    });
  });

  it('finds due only active listeners of live workspaces with no finished run today', async () => {
    const orgId = await workspace();
    const gone = await workspace();
    const due = async () =>
      new Set((await repository.due(day(), 1439, 10000)).map((row) => row.id));
    const create = async (organizationId: string) =>
      (await repository.create(organizationId, values(), 100))!.id;
    const [fresh, open, finished, yesterday, paused, removed, orphan] = [
      await create(orgId),
      await create(orgId),
      await create(orgId),
      await create(orgId),
      await create(orgId),
      await create(orgId),
      await create(gone),
    ];
    await openRun(open, day());
    const done = await openRun(finished, day());
    await repository.finishRun(done.id, 'We could not check today. Try again.');
    const old = await openRun(yesterday, '2026-12-01');
    await repository.finishRun(old.id, null);
    await repository.update(orgId, paused, { ...values(), active: false });
    await repository.remove(orgId, removed);
    await db.organization.update({
      where: { id: gone },
      data: { deletedAt: new Date() },
    });

    const ids = await due();

    expect([fresh, open, yesterday].every((id) => ids.has(id))).toBe(true);
    expect([finished, paused, removed, orphan].some((id) => ids.has(id))).toBe(
      false
    );
  });

  it('leaves a listener alone until its minute of the day', async () => {
    const orgId = await workspace();
    const { id } = (await repository.create(
      orgId,
      { ...values(), runMinute: 600 },
      2
    ))!;
    const isDue = async (minute: number) =>
      (await repository.due(day(), minute, 10000)).some((row) => row.id === id);

    expect(await isDue(599)).toBe(false);
    expect(await isDue(600)).toBe(true);
    expect(await isDue(1439)).toBe(true);
    // a check left open, say by Check now, does not wait for the minute
    await openRun(id, day());
    expect(await isDue(0)).toBe(true);
    // for the job only, no screen is told
    expect((await service.list(orgId)).listeners[0]).not.toHaveProperty(
      'runMinute'
    );
  });

  it('scores nothing for a listener paused after its search', async () => {
    const orgId = await workspace();
    const { id } = await listener(orgId);
    const run = await openRun(id, day());
    await repository.saveFound(
      { id: run.id, listenerId: id },
      [{ ...conversation('a'), source: 'web' }],
      []
    );

    await repository.update(orgId, id, { ...values(), active: false });

    expect(await repository.waiting(id, 25)).toEqual([]);
  });

  it('finishes a run that was paused half way once it is on again', async () => {
    const orgId = await workspace();
    const { id } = await service.create(orgId, values());
    const run = await runOf(id);
    const many = (from: number) =>
      Array.from({ length: 15 }, (_, index) => `${from + index}`);
    asked = { 'plan meals': many(0), 'quick dinner': many(15) };
    score.mockImplementationOnce(async (_description, batch) => {
      await service.update(orgId, id, { ...values(), active: false });
      return new Map(
        batch.map((_item, index) => [index, { score: 90, idea: 'x' }])
      );
    });
    const lastRun = async () =>
      (await service.list(orgId)).listeners[0].lastRun;

    await service.run(run.id);
    expect(await lastRun()).toMatchObject({ error: 'Listening is paused.' });

    await service.update(orgId, id, values());
    expect(await lastRun()).toMatchObject({ running: true, error: null });
    await service.run(run.id);

    expect(await lastRun()).toMatchObject({ running: false, error: null });
    expect((await items(id)).filter((row) => row.score === null)).toEqual([]);
    expect(search).toHaveBeenCalledTimes(2);
  });

  const usedUp = {
    status: 400,
    message: "You have used today's checks, try again tomorrow.",
  };
  // A day's run of a listener that was removed again, `times` times over
  const useRuns = async (orgId: string, times: number) => {
    for (let index = 0; index < times; index++) {
      const { id } = await service.create(orgId, values(`Again ${index}`));
      await service.run((await runOf(id)).id);
      await service.remove(orgId, id);
    }
  };
  const runsOf = (organizationId: string) =>
    db.listenerRun.count({ where: { listener: { organizationId } } });

  it('stops checking after 4 runs in a day, removed listeners included', async () => {
    const orgId = await workspace();
    await useRuns(orgId, 4);

    await expect(service.create(orgId, values('Fifth'))).rejects.toMatchObject(
      usedUp
    );

    expect((await service.list(orgId)).listeners).toEqual([]);
    expect(search).toHaveBeenCalledTimes(8);
    await service.create(await workspace(), values('Elsewhere'));
  });

  it('refuses a fifth run by any request, and the sweep passes it by', async () => {
    const orgId = await workspace();
    const waiting = await listener(orgId, 'Since yesterday');
    const off = (await repository.create(
      orgId,
      { ...values('Off'), active: false },
      2
    ))!;
    await service.remove(orgId, off.id);
    await useRuns(orgId, 3);
    const checked = await service.create(orgId, values('Checked'));
    await service.run((await runOf(checked.id)).id);
    const paused = { ...values('Checked'), active: false };

    await expect(service.runNow(orgId, waiting.id)).rejects.toMatchObject(
      usedUp
    );
    // only this one, other tests leave listeners in the database
    const due = jest
      .spyOn(repository, 'due')
      .mockResolvedValueOnce([{ id: waiting.id, organizationId: orgId }]);
    await service.startDue();
    due.mockRestore();
    expect(
      await db.listenerRun.count({ where: { listenerId: waiting.id } })
    ).toBe(0);
    await service.update(orgId, waiting.id, { ...values(), active: false });
    await expect(
      service.update(orgId, waiting.id, values())
    ).rejects.toMatchObject(usedUp);

    // a listener that has its run of the day is not asking for another
    await expect(service.runNow(orgId, checked.id)).resolves.toMatchObject({
      running: false,
    });
    await service.update(orgId, checked.id, paused);
    await service.update(orgId, checked.id, values('Checked'));
    expect(await runsOf(orgId)).toBe(4);
  });

  it('keeps to 4 runs when many are asked for at once', async () => {
    const orgId = await workspace();
    const ids: string[] = [];
    for (let index = 0; index < 8; index++) {
      ids.push((await repository.create(orgId, values(), 100))!.id);
    }

    const results = await Promise.allSettled(
      ids.map((id) => service.runNow(orgId, id))
    );

    expect(await runsOf(orgId)).toBeLessThanOrEqual(4);
    expect(
      results.filter((one) => one.status === 'fulfilled').length
    ).toBeLessThanOrEqual(4);
    for (const one of results) {
      if (one.status === 'rejected') {
        expect([400, 409]).toContain(one.reason.status);
      }
    }
  });

  it('forgets rejected conversations after 30 days, and keeps matches', async () => {
    const orgId = await workspace();
    const { id } = await listener(orgId);
    const run = await openRun(id, '2026-11-01');
    const long = dayjs().subtract(31, 'day').toDate();
    await db.listenerItem.createMany({
      data: [
        { name: 'kept', score: 90, idea: 'x', createdAt: long },
        { name: 'forgotten', score: 5, idea: null, createdAt: long },
        { name: 'waiting', score: null, idea: null, createdAt: long },
        { name: 'recent', score: 5, idea: null, createdAt: new Date() },
      ].map(({ name, ...rest }) => ({
        ...conversation(name),
        ...rest,
        listenerId: id,
        runId: run.id,
        source: 'web',
      })),
    });
    asked = {};

    await service.run(run.id);

    expect((await items(id)).map((row) => row.url.split('/').pop())).toEqual([
      'kept',
      'recent',
      'waiting',
    ]);
  });

  it('counts as content of a workspace, and is erased with the account', async () => {
    const userId = (
      await db.user.create({
        data: { email: `${randomUUID()}@example.invalid`, timezone: 0 },
        select: { id: true },
      })
    ).id;
    const own = async () =>
      (
        await db.organization.create({
          data: {
            name: 'My workspace',
            users: { create: { userId, role: 'SUPERADMIN' } },
          },
          select: { id: true },
        })
      ).id;
    const [gone, kept] = [await own(), await own()];
    expect(await isWorkspaceEmpty(db, gone)).toBe(true);
    for (const orgId of [gone, kept]) {
      const { id } = await listener(orgId);
      const run = await openRun(id, day());
      await service.run(run.id);
    }
    expect(await isWorkspaceEmpty(db, gone)).toBe(false);

    await new IntegrationRepository(
      { model: db } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      db as never
    ).deleteIntegrationsForAccount(gone);

    const left = async (organizationId: string) => [
      await db.listener.count({ where: { organizationId } }),
      await db.listenerRun.count({ where: { listener: { organizationId } } }),
      await db.listenerItem.count({ where: { listener: { organizationId } } }),
    ];
    expect(await left(gone)).toEqual([0, 0, 0]);
    expect(await left(kept)).toEqual([1, 1, 3]);
  });
});
