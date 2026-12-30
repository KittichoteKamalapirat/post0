import { createServer } from 'http';
import { AddressInfo } from 'net';
import { Prisma } from '@prisma/client';
import { ListenerRepository } from './listener.repository';
import { ListenerService } from './listener.service';

jest.mock('@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service', () => ({
  SubscriptionService: class {},
}));

const found = (url: string) => ({ url, title: `About ${url}`, snippet: 'text' });

const item = (index: number) => ({
  id: `i${index}`,
  ...found(`https://www.reddit.com/r/a/comments/${index}`),
  score: null as number | null,
  idea: null as string | null,
});

const source = (
  identifier: string,
  search = jest.fn(async (question: string) => [
    found(`https://www.quora.com/${identifier}-${question}`),
  ])
) => ({ identifier, name: identifier, isEnabled: () => true, search });

const everyItem =
  (score: number, idea: string | null = 'A hook') =>
  async (_description: string, items: unknown[]) =>
    new Map(items.map((_item, index) => [index, { score, idea }]));

type Options = {
  listener?: Record<string, unknown>;
  run?: Record<string, unknown>;
  items?: ReturnType<typeof item>[];
  sources?: ReturnType<typeof source>[];
  openai?: object;
};

function setup(options: Options = {}) {
  const listener = {
    organizationId: 'o1',
    description: 'People stuck on what to cook',
    questions: ['plan meals', 'quick dinner'],
    active: true,
    runMinute: 0,
    deletedAt: null as Date | null,
    organization: { deletedAt: null as Date | null },
    ...options.listener,
  };
  const run = {
    id: 'r1',
    listenerId: 'l1',
    searchedAt: null as Date | null,
    finishedAt: null as Date | null,
    error: null as string | null,
    unavailable: [] as string[],
    ...options.run,
  };
  const items = options.items ?? [];

  // Holds what the rows would, so a test reads the outcome and not the calls
  const repository = {
    getRun: jest.fn(async () => ({ ...run, listener })),
    getById: jest.fn(async () => ({ id: 'l1', ...listener, runs: [] as never[] })),
    openRun: jest.fn(async () => ({ ...run, _count: { items: items.length } })),
    countRuns: jest.fn(async () => 0),
    create: jest.fn(async (_orgId: string, values: object) => {
      Object.assign(listener, values);
      return { id: 'l1' };
    }),
    due: jest.fn(async (_day: string, minute: number) =>
      listener.runMinute <= minute
        ? [{ id: 'l1', organizationId: 'o1' }]
        : []
    ),
    saveFound: jest.fn(async (_run, rows, unavailable: string[]) => {
      items.push(
        ...rows.map((row: object, index: number) => ({
          ...row,
          id: `f${index}`,
          score: null as number | null,
          idea: null as string | null,
        }))
      );
      run.searchedAt = new Date();
      run.unavailable = unavailable;
    }),
    waiting: jest.fn(async (_listenerId: string, take: number) =>
      listener.active
        ? items.filter((row) => row.score === null).slice(0, take)
        : []
    ),
    saveScores: jest.fn(async (scores) => {
      for (const { id, score, idea } of scores) {
        Object.assign(items.find((row) => row.id === id)!, { score, idea });
      }
    }),
    finishRun: jest.fn(async (_id: string, error: string | null) => {
      if (!run.finishedAt) {
        Object.assign(run, { finishedAt: new Date(), error });
      }
    }),
    dropRejected: jest.fn(),
    pauseAll: jest.fn(async () => {
      listener.active = false;
    }),
  };

  const sources = options.sources ?? [source('web')];
  const openai = { scoreConversations: jest.fn(everyItem(80)) };
  const billing = { planTier: jest.fn(async () => 'PRO') };
  const startWorkflow = jest.fn(async () => undefined);
  const service = new ListenerService(
    repository as never,
    { getSources: () => sources, nameOf: (id: string) => id } as never,
    (options.openai ?? openai) as never,
    billing as never,
    { getSubscriptionByOrganizationId: async () => null as null } as never,
    {
      client: {
        getRawClient: () => ({ workflow: { start: startWorkflow } }),
      },
    } as never
  );

  const searches = () =>
    sources.reduce((total, one) => total + one.search.mock.calls.length, 0);
  const spent = () => searches() + openai.scoreConversations.mock.calls.length;

  return {
    service,
    repository,
    listener,
    run,
    items,
    openai,
    billing,
    startWorkflow,
    searches,
    spent,
  };
}

const env = process.env;
beforeEach(() => {
  process.env = { ...env, POST0_LISTENING_ENABLED: 'true' };
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  process.env = env;
  jest.restoreAllMocks();
});

describe('a listener run', () => {
  it('asks every question, scores what it found and finishes', async () => {
    const { service, run, items, searches } = setup();

    await service.run('r1');

    expect(searches()).toBe(2);
    expect(items.map((row) => [row.score, row.idea])).toEqual([
      [80, 'A hook'],
      [80, 'A hook'],
    ]);
    expect(run).toMatchObject({ error: null, unavailable: [] });
    expect(run.finishedAt).not.toBeNull();
  });

  it('spends nothing once it has finished, whatever is left to score', async () => {
    const { service, spent } = setup({
      run: { finishedAt: new Date() },
      items: [item(1)],
    });

    await service.run('r1');

    expect(spent()).toBe(0);
  });

  it('does not search again once the search was saved', async () => {
    const { service, searches, items } = setup({
      run: { searchedAt: new Date() },
      items: [item(1)],
    });

    await service.run('r1');

    expect(searches()).toBe(0);
    expect(items[0].score).toBe(80);
  });

  it('goes straight to scoring when retried after the model failed', async () => {
    const { service, openai, searches, run, items } = setup();
    openai.scoreConversations.mockRejectedValueOnce(new Error('overloaded'));

    await expect(service.run('r1')).rejects.toThrow('overloaded');
    expect(run.finishedAt).toBeNull();
    const searched = searches();

    await service.run('r1');

    expect(searches()).toBe(searched);
    expect(items.every((row) => row.score === 80)).toBe(true);
    expect(run.finishedAt).not.toBeNull();
  });

  it('gives an item the model left out a 0, and does not ask about it again', async () => {
    const { service, openai, items } = setup({
      run: { searchedAt: new Date() },
      items: [item(1), item(2)],
    });
    openai.scoreConversations.mockResolvedValue(
      new Map([[1, { score: 90, idea: 'A hook' }]])
    );

    await service.run('r1');

    expect(items.map((row) => [row.score, row.idea])).toEqual([
      [0, null],
      [90, 'A hook'],
    ]);
    expect(openai.scoreConversations).toHaveBeenCalledTimes(1);
  });

  it.each([
    [69, 'A hook', 69, null],
    [70, 'A hook', 70, 'A hook'],
    [72.6, 'A hook', 73, 'A hook'],
    [140, 'A hook', 100, 'A hook'],
    [-3, 'A hook', 0, null],
    [85, null, 85, 'About https://www.reddit.com/r/a/comments/1'],
  ])(
    'keeps only from a score of 70: %s with idea %s',
    async (score, idea, stored, kept) => {
      const { service, openai, items } = setup({
        run: { searchedAt: new Date() },
        items: [item(1)],
      });
      openai.scoreConversations.mockImplementation(everyItem(score, idea));

      await service.run('r1');

      expect([items[0].score, items[0].idea]).toEqual([stored, kept]);
    }
  );

  it('stores an idea without what the database refuses', async () => {
    const { service, openai, items } = setup({
      run: { searchedAt: new Date() },
      items: [item(1)],
    });
    openai.scoreConversations.mockImplementation(
      everyItem(90, '\u0000' + 'z'.repeat(299) + '\u{1F600}')
    );

    await service.run('r1');

    expect(items[0].idea).toBe('z'.repeat(299));
  });

  it('sends at most 8 batches of 25, the rest waits', async () => {
    const { service, openai, items, run } = setup({
      run: { searchedAt: new Date() },
      items: Array.from({ length: 230 }, (_, index) => item(index)),
    });

    await service.run('r1');

    expect(openai.scoreConversations).toHaveBeenCalledTimes(8);
    expect(
      openai.scoreConversations.mock.calls.every(
        ([, batch]) => batch.length === 25
      )
    ).toBe(true);
    expect(items.filter((row) => row.score === null)).toHaveLength(30);
    expect(run.finishedAt).not.toBeNull();
  });

  it('names a source that did not answer and keeps the others', async () => {
    const broken = source(
      'broken',
      jest.fn(async () => {
        throw new Error('401');
      })
    );
    const { service, run, items } = setup({
      sources: [broken, source('web')],
    });

    await service.run('r1');

    expect(run.unavailable).toEqual(['broken']);
    expect(items).toHaveLength(2);
    expect(run.error).toBeNull();
  });

  it('keeps what a source found before it failed', async () => {
    const flaky = source('web');
    flaky.search.mockImplementationOnce(async () => [
      found('https://www.quora.com/first'),
    ]);
    flaky.search.mockImplementationOnce(async () => {
      throw new Error('timeout');
    });
    const { service, run, items } = setup({ sources: [flaky] });

    await service.run('r1');

    expect(items).toHaveLength(1);
    expect(run.unavailable).toEqual(['web']);
  });

  it('fails, to be tried again, when no source answers', async () => {
    const broken = source(
      'web',
      jest.fn(async () => {
        throw new Error('401');
      })
    );
    const { service, run, items, openai } = setup({ sources: [broken] });

    await expect(service.run('r1')).rejects.toThrow('No listening source');

    expect(run).toMatchObject({ searchedAt: null, finishedAt: null });
    expect(items).toHaveLength(0);
    expect(openai.scoreConversations).not.toHaveBeenCalled();
  });

  it('does not call a run done that a pause cut short', async () => {
    const { service, openai, listener, run, items } = setup({
      run: { searchedAt: new Date() },
      items: Array.from({ length: 30 }, (_, index) => item(index)),
    });
    openai.scoreConversations.mockImplementation(async (description, batch) => {
      listener.active = false;
      return everyItem(80)(description, batch);
    });

    await service.run('r1');

    expect(items.filter((row) => row.score === null)).toHaveLength(5);
    expect(run.error).toBe('Listening is paused.');
  });

  it('closes with a message and spends nothing when no source is set up', async () => {
    const { service, run, spent } = setup({ sources: [] });

    await expect(service.run('r1')).resolves.toBeUndefined();

    expect(run.error).toBe('Listening is not set up yet.');
    expect(spent()).toBe(0);
  });

  it('pauses the listeners of a lapsed plan and spends nothing', async () => {
    const { service, billing, listener, run, spent } = setup();
    billing.planTier.mockResolvedValue('FREE');

    await service.run('r1');

    expect(listener.active).toBe(false);
    expect(run.error).toBe('Your plan does not include listening.');
    expect(spent()).toBe(0);
  });

  it('spends nothing while the plan cannot be looked up', async () => {
    const { service, billing, listener, run, spent } = setup();
    billing.planTier.mockRejectedValue(new Error('RevenueCat is down'));

    await expect(service.run('r1')).rejects.toThrow('RevenueCat is down');

    expect(listener.active).toBe(true);
    expect(run.finishedAt).toBeNull();
    expect(spent()).toBe(0);
  });

  it.each([
    ['a paused listener', { active: false }],
    ['a removed listener', { deletedAt: new Date() }],
    ['a removed workspace', { organization: { deletedAt: new Date() } }],
  ])('spends nothing for %s', async (_name, listener) => {
    const { service, run, spent } = setup({ listener });

    await service.run('r1');

    expect(run.error).toBe('Listening is paused.');
    expect(spent()).toBe(0);
  });

  it('spends nothing with listening turned off', async () => {
    const { service, run, spent } = setup();
    process.env.POST0_LISTENING_ENABLED = 'false';

    await service.run('r1');

    expect(run.error).toBe('Listening is paused.');
    expect(spent()).toBe(0);
  });

  it('closes a run that used all its retries, without changing a finished one', async () => {
    const { service, run } = setup();

    await service.failRun('r1');
    expect(run.error).toBe('We could not check today. Try again.');

    Object.assign(run, { error: null });
    await service.failRun('r1');
    expect(run.error).toBeNull();
  });
});

// The real scoring method against a local server, so that what the model answers
// and not what a mock throws decides the run
describe('a batch the model will not score', () => {
  it('is set aside, and the next batch is still scored', async () => {
    const asked: number[] = [];
    const server = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        const lines = JSON.parse(body)
          .messages[1].content.split('Conversations:\n')[1]
          .split('\n');
        asked.push(lines.length);
        const conversations = lines.map((_line: string, number: number) => ({
          number,
          score: 90,
          idea: 'A hook',
        }));
        res.setHeader('content-type', 'application/json');
        res.end(
          JSON.stringify({
            id: 'chatcmpl-test',
            object: 'chat.completion',
            created: 0,
            model: 'gpt-6-luna',
            choices: [
              {
                index: 0,
                finish_reason: 'stop',
                message:
                  asked.length === 1
                    ? { role: 'assistant', content: null, refusal: 'No.' }
                    : {
                        role: 'assistant',
                        refusal: null,
                        content: JSON.stringify({ conversations }),
                      },
              },
            ],
          })
        );
      });
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    process.env.OPENAI_API_KEY = 'sk-test';
    process.env.OPENAI_BASE_URL = `http://127.0.0.1:${
      (server.address() as AddressInfo).port
    }/v1`;
    let openai: object;
    // the client reads its address when the module loads
    jest.isolateModules(() => {
      const {
        OpenaiService,
      } = require('@post0/nestjs-libraries/openai/openai.service');
      openai = new OpenaiService();
    });
    const { service, run, items } = setup({
      openai,
      run: { searchedAt: new Date() },
      items: Array.from({ length: 30 }, (_, index) => item(index)),
    });

    try {
      await service.run('r1');
    } finally {
      await new Promise((done) => server.close(done));
    }

    expect(asked).toEqual([25, 5]);
    expect(items.map((row) => row.score)).toEqual([
      ...Array(25).fill(0),
      ...Array(5).fill(90),
    ]);
    expect(run.error).toBeNull();
    expect(run.finishedAt).not.toBeNull();
  });
});

describe('starting runs', () => {
  it('starts one workflow per run, named after it', async () => {
    const { service, startWorkflow } = setup();

    await service.runNow('o1', 'l1');

    expect(startWorkflow).toHaveBeenCalledWith(
      'listenerRunWorkflow',
      expect.objectContaining({
        workflowId: 'listener-run-r1',
        taskQueue: 'main',
        args: [{ runId: 'r1' }],
        workflowIdConflictPolicy: 'USE_EXISTING',
      })
    );
  });

  it('answers with the open run while Temporal is down', async () => {
    const { service, startWorkflow } = setup();
    startWorkflow.mockRejectedValue(new Error('connection refused'));

    await expect(service.runNow('o1', 'l1')).resolves.toMatchObject({
      running: true,
      checkedAt: null,
    });
  });

  it('starts nothing after the run of the day finished', async () => {
    const { service, startWorkflow } = setup({
      run: { finishedAt: new Date('2026-12-26T00:04:10.000Z') },
    });

    await expect(service.runNow('o1', 'l1')).resolves.toMatchObject({
      running: false,
      checkedAt: '2026-12-26T00:04:10.000Z',
    });
    expect(startWorkflow).not.toHaveBeenCalled();
  });

  it('refuses a run once the day has none left, and the sweep skips it', async () => {
    const { service, repository, startWorkflow } = setup();
    repository.openRun.mockResolvedValue(null);

    await expect(service.runNow('o1', 'l1')).rejects.toMatchObject({
      status: 400,
      message: "You have used today's checks, try again tomorrow.",
    });
    await expect(service.startDue()).resolves.toBeUndefined();
    expect(startWorkflow).not.toHaveBeenCalled();
  });

  it('refuses to run a paused listener', async () => {
    const { service, startWorkflow } = setup({ listener: { active: false } });

    await expect(service.runNow('o1', 'l1')).rejects.toMatchObject({
      status: 400,
    });
    expect(startWorkflow).not.toHaveBeenCalled();
  });

  it('starts what is due, and nothing with listening turned off', async () => {
    const { service, startWorkflow } = setup();

    await service.startDue();
    expect(startWorkflow).toHaveBeenCalledTimes(1);

    process.env.POST0_LISTENING_ENABLED = 'false';
    await service.startDue();
    expect(startWorkflow).toHaveBeenCalledTimes(1);
  });

  it('refuses requests that would spend with listening turned off', async () => {
    const { service, startWorkflow } = setup();
    delete process.env.POST0_LISTENING_ENABLED;
    const body = {
      name: 'Cooks',
      description: 'People stuck on dinner',
      questions: ['dinner ideas'],
      active: true,
    };

    for (const request of [
      () => service.create('o1', body),
      () => service.update('o1', 'l1', body),
      () => service.runNow('o1', 'l1'),
    ]) {
      await expect(request()).rejects.toMatchObject({ status: 503 });
    }
    expect(startWorkflow).not.toHaveBeenCalled();
  });
});

describe('the minute of the day a listener is due from', () => {
  const at = (time: string) =>
    jest.useFakeTimers().setSystemTime(new Date(`2026-12-26T${time}Z`));
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    ['00:00:00', 0],
    ['09:17:59', 557],
    ['23:30:00', 1410],
    // a sweep every 15 minutes could pass by a later one until the day ends
    ['23:59:00', 1410],
  ])('is kept when it is made at %s: %i', async (time, minute) => {
    at(time);
    const { service, listener } = setup();

    await service.create('o1', {
      name: 'Cooks',
      description: 'People stuck on dinner',
      questions: ['dinner ideas'],
      active: false,
    });

    expect(listener.runMinute).toBe(minute);
  });

  it('is when the sweep starts it, and not before', async () => {
    const { service, startWorkflow } = setup({ listener: { runMinute: 557 } });

    at('09:16:59');
    await service.startDue();
    expect(startWorkflow).not.toHaveBeenCalled();

    at('09:17:00');
    await service.startDue();
    expect(startWorkflow).toHaveBeenCalledTimes(1);
  });
});

describe('a create the database turns away for running beside another', () => {
  const conflict = new Prisma.PrismaClientKnownRequestError('write conflict', {
    code: 'P2034',
    clientVersion: '6.5.0',
  });
  const create = ($transaction: jest.Mock) =>
    new ListenerRepository({ $transaction } as never).create(
      'o1',
      { name: 'Cooks', description: 'Dinner', questions: [], active: true },
      2
    );

  it('is asked once more', async () => {
    const $transaction = jest
      .fn()
      .mockRejectedValueOnce(conflict)
      .mockResolvedValue({ id: 'l1' });

    await expect(create($transaction)).resolves.toEqual({ id: 'l1' });
    expect($transaction).toHaveBeenCalledTimes(2);
  });

  it('gives up after the second refusal', async () => {
    const $transaction = jest.fn().mockRejectedValue(conflict);

    await expect(create($transaction)).rejects.toBe(conflict);
    expect($transaction).toHaveBeenCalledTimes(2);
  });

  it('does not repeat any other failure', async () => {
    const $transaction = jest.fn().mockRejectedValue(new Error('down'));

    await expect(create($transaction)).rejects.toThrow('down');
    expect($transaction).toHaveBeenCalledTimes(1);
  });
});
