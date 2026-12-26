import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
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

const metric = (label: string, ...totals: (string | number)[]) => ({
  label,
  percentageChange: 0,
  data: totals.map((total) => ({ total, date: '2027-01-08' })),
});

describe('the agent run', () => {
  const env = process.env;
  const start = dayjs.utc().startOf('day').subtract(4, 'day');
  const channel = {
    id: 'channel',
    organizationId: 'org',
    name: 'Coach Andy',
    providerIdentifier: 'instagram',
  };
  const post = (id: string, content: string, day: number) => ({
    id,
    content,
    publishDate: start
      .add(day - 1, 'day')
      .add(1, 'minute')
      .toDate(),
    releaseURL: `https://instagram.test/${id}`,
  });
  const repository = {
    getChannel: jest.fn(),
    getPublishedPosts: jest.fn(),
    getNotes: jest.fn(),
    saveNote: jest.fn(),
  };
  const checkAnalytics = jest.fn();
  const checkPostAnalytics = jest.fn();
  const service = new AgentRunService(
    repository as never,
    { checkAnalytics } as never,
    { checkPostAnalytics } as never,
    { getSocialIntegration: () => ({ name: 'Instagram' }) } as never
  );

  beforeEach(() => {
    mockRedis.clear();
    jest.resetAllMocks();
    process.env = {
      ...env,
      POST0_AGENT_PAGE_ENABLED: 'true',
      POST0_AGENT_CHANNEL_ID: 'channel',
      POST0_AGENT_START_DATE: start.format('YYYY-MM-DD'),
    };
    repository.getChannel.mockResolvedValue(channel);
    repository.getPublishedPosts.mockResolvedValue([]);
    repository.getNotes.mockResolvedValue([]);
    checkAnalytics.mockResolvedValue([]);
    checkPostAnalytics.mockResolvedValue([]);
  });
  afterEach(() => {
    process.env = env;
  });

  it('is not found while the page is switched off', async () => {
    process.env.POST0_AGENT_PAGE_ENABLED = 'false';

    await expect(service.getRun()).rejects.toMatchObject({ status: 404 });
    expect(repository.getChannel).not.toHaveBeenCalled();
  });

  it('has no run while no channel is set', async () => {
    delete process.env.POST0_AGENT_CHANNEL_ID;

    expect(await service.getRun()).toBeNull();
    expect(repository.getChannel).not.toHaveBeenCalled();
  });

  it('adds up the views of the posts and reads the first line of each', async () => {
    repository.getPublishedPosts.mockResolvedValue([
      post('a', '<p>Toss higher</p><p>Second line #tennis</p>', 1),
      post('b', `<p>${'Long '.repeat(40)}</p>`, 3),
      post('c', '<p>Gone from the platform</p>', 4),
    ]);
    checkPostAnalytics.mockImplementation(async (_org, id) =>
      id === 'c'
        ? { missing: true }
        : [metric('Likes', 9), metric('Views', 100, id === 'a' ? 1200 : 300)]
    );
    // Instagram counts new followers a day, which is not how many it has
    checkAnalytics.mockResolvedValue([metric('Follower Count', 12)]);

    const run = await service.getRun();

    expect(run).toMatchObject({
      account: 'Coach Andy',
      platform: 'Instagram',
      day: 5,
      views: 1500,
      postCount: 3,
    });
    expect(run).not.toHaveProperty('followers', expect.anything());
    expect(run?.posts[0]).toEqual({
      day: 1,
      hook: 'Toss higher',
      views: 1200,
      url: 'https://instagram.test/a',
    });
    expect(run?.posts[1].hook).toHaveLength(90);
    expect(run?.posts[1].hook.endsWith('…')).toBe(true);
    expect(run?.posts[2].views).toBeUndefined();
  });

  it('shows the follower number of a platform that gives it', async () => {
    checkAnalytics.mockResolvedValue([metric('Followers', '7400', '7523')]);

    expect(await service.getRun()).toMatchObject({ followers: 7523 });
  });

  it('asks the platforms once for many visitors', async () => {
    await service.getRun();
    await service.getRun();

    expect(checkAnalytics).toHaveBeenCalledTimes(1);
  });

  it('saves a note only for the workspace of the channel', async () => {
    repository.saveNote.mockResolvedValue({ day: 2, text: 'Hello' });

    await expect(
      service.saveNote('stranger', { day: 2, text: 'Hello' })
    ).rejects.toMatchObject({ status: 404 });
    expect(repository.saveNote).not.toHaveBeenCalled();

    expect(await service.saveNote('org', { day: 2, text: 'Hello' })).toEqual({
      day: 2,
      text: 'Hello',
    });
    expect(repository.saveNote).toHaveBeenCalledWith('channel', 2, 'Hello');
  });
});
