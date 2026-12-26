import { ToolsService } from './tools.service';

const mockRedis = new Map<string, number>();
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    get: async (key: string) => mockRedis.get(key) ?? null,
    incr: async (key: string) => {
      mockRedis.set(key, (mockRedis.get(key) || 0) + 1);
      return mockRedis.get(key);
    },
    decr: async (key: string) => {
      mockRedis.set(key, (mockRedis.get(key) || 0) - 1);
      return mockRedis.get(key);
    },
    expire: async () => 1,
  },
}));
jest.mock('@post0/nestjs-libraries/openai/openai.service', () => ({
  OpenaiService: class {},
}));

const status = (code: number) => ({ status: code });

const answer = {
  score: 38.4,
  reason: 'No number and no result.',
  stronger: [
    { line: 'Stop chopping first', score: 79 },
    { line: ' I cook dinner in [9 minutes] ', score: 91 },
    { line: '', score: 99 },
    { line: 'Three things slow cooks do', score: 140 },
    { line: 'A fourth one', score: 60 },
  ],
};

const setup = (scoreHook = jest.fn(async () => answer as any)) => ({
  service: new ToolsService({ scoreHook } as any),
  scoreHook,
});

describe('ToolsService', () => {
  beforeEach(() => {
    mockRedis.clear();
    process.env.POST0_TOOLS_ENABLED = 'true';
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    delete process.env.POST0_TOOLS_ENABLED;
    jest.restoreAllMocks();
  });

  it('does not exist while the beta switch is off', async () => {
    delete process.env.POST0_TOOLS_ENABLED;
    const { service, scoreHook } = setup();

    await expect(service.getTools('org')).rejects.toMatchObject(status(404));
    await expect(
      service.testHook('org', { line: 'A line' })
    ).rejects.toMatchObject(status(404));
    expect(scoreHook).not.toHaveBeenCalled();
  });

  it('scores a line and gives the three best versions, best first', async () => {
    const { service, scoreHook } = setup();

    const result = await service.testHook('org', {
      line: '  Here are some tips  ',
    });

    expect(scoreHook).toHaveBeenCalledWith('Here are some tips');
    expect(result).toEqual({
      line: 'Here are some tips',
      score: 38,
      reason: 'No number and no result.',
      stronger: [
        { line: 'Three things slow cooks do', score: 100 },
        { line: 'I cook dinner in [9 minutes]', score: 91 },
        { line: 'Stop chopping first', score: 79 },
      ],
      left: 9,
      limit: 10,
    });
  });

  it('gives a workspace 10 tests a day, each workspace its own', async () => {
    const { service, scoreHook } = setup();
    for (let i = 0; i < 10; i++) {
      await service.testHook('org', { line: 'A line' });
    }

    expect(await service.getTools('org')).toEqual({
      hookTest: { left: 0, limit: 10 },
    });
    await expect(
      service.testHook('org', { line: 'A line' })
    ).rejects.toMatchObject(status(429));
    expect(scoreHook).toHaveBeenCalledTimes(10);
    expect(await service.getTools('other')).toEqual({
      hookTest: { left: 10, limit: 10 },
    });
  });

  it('gives back a test that got no answer, and a refused one', async () => {
    const { service } = setup(
      jest.fn(async () => {
        throw new Error('timeout');
      })
    );
    await expect(
      service.testHook('org', { line: 'A line' })
    ).rejects.toMatchObject(status(500));
    expect(await service.getTools('org')).toEqual({
      hookTest: { left: 10, limit: 10 },
    });

    mockRedis.set([...mockRedis.keys()][0], 10);
    await expect(
      service.testHook('org', { line: 'A line' })
    ).rejects.toMatchObject(status(429));
    expect([...mockRedis.values()]).toEqual([10]);
  });

  it('counts a test whose answer was paid for and came back empty', async () => {
    const { service } = setup(
      jest.fn(async () => ({ ...answer, stronger: [] }))
    );

    await expect(
      service.testHook('org', { line: 'A line' })
    ).rejects.toMatchObject(status(500));
    expect(await service.getTools('org')).toEqual({
      hookTest: { left: 9, limit: 10 },
    });
  });
});
