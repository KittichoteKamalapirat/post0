import { LengthFinishReasonError } from 'openai/error';
import sharp from 'sharp';
import { DataforseoError } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { ToolsService } from './tools.service';

const mockRedis = new Map<string, any>();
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
    set: async (key: string, value: string) => mockRedis.set(key, value),
    hset: async (key: string, field: string, value: string) =>
      mockRedis.set(key, { ...mockRedis.get(key), [field]: value }),
    hvals: async (key: string) => Object.values(mockRedis.get(key) || {}),
    expire: async () => 1,
  },
}));
jest.mock('../posts/posts.service', () => ({ PostsService: class {} }));
jest.mock('@post0/nestjs-libraries/openai/openai.service', () => ({
  OpenaiService: class {},
}));

const status = (code: number) => ({ status: code });
const org = { id: 'org' } as any;

const answer = {
  score: 38.4,
  reason: 'No number and no result.',
  kind: 'howTo',
  stronger: [
    { line: 'Stop chopping first', score: 79, kind: 'question' },
    { line: ' I cook dinner in [9 minutes] ', score: 91, kind: 'nonsense' },
    { line: '', score: 99 },
    { line: 'Three things slow cooks do', score: 140 },
    { line: 'A fourth one', score: 60 },
  ],
};

const breakdown = {
  name: 'Mistake then fix',
  why: 'It names a mistake the viewer makes, so they stay for the fix.',
  beats: [
    { part: 'Hook', does: 'Names a mistake.', line: ' You plan meals wrong ' },
    { part: 'Fix', does: 'Shows the fix.', line: 'Paste one link instead' },
    { part: '', does: 'Nothing.', line: 'Dropped' },
  ],
};

const body = {
  words: 'Stop stretching before you run. Do this instead.',
  idea: 'My app turns a recipe video into a shopping list',
};

const part = (points: number) => ({ points, note: ' A note. ' });
const fix = (part: string, title: string) => ({
  part,
  title,
  text: ' Do it. ',
});
const adScore = {
  verdict: ' It is clear, but nobody knows what to do next. ',
  format: 'usVsThem',
  stop: part(14.4),
  clear: part(25),
  offer: part(9),
  trust: part(-3),
  next: part(0),
  fixes: [
    fix('stop', ' Make the headline bigger '),
    fix('clear', ''),
    fix('colors', 'Not one of the parts'),
    fix('next', 'Add a button'),
    fix('trust', 'Third'),
    fix('offer', 'Fourth'),
  ],
};

const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 4, background: '#0000' } });

const metric = (label: string, ...totals: (string | number)[]) => ({
  label,
  percentageChange: 0,
  data: totals.map((total) => ({ total, date: '2026-12-26' })),
});

// What a workspace has connected: two channels that can be graded, one whose
// platform does not allow it, and one that is switched off
const channels = [
  { id: 'tiktok', providerIdentifier: 'tiktok', name: 'Andy', picture: 'a' },
  {
    id: 'insta',
    providerIdentifier: 'instagram',
    name: 'Andy IG',
    picture: 'b',
  },
  { id: 'tube', providerIdentifier: 'youtube', name: 'Andy YT', picture: 'c' },
  {
    id: 'off',
    providerIdentifier: 'tiktok',
    name: 'Old',
    picture: 'd',
    disabled: true,
  },
  {
    id: 'gone',
    providerIdentifier: 'tiktok',
    name: 'Gone',
    picture: 'e',
    deletedAt: new Date(),
  },
].map((channel) => ({
  type: 'social',
  token: 'secret',
  disabled: false,
  deletedAt: null,
  ...channel,
}));
const channel = ({ id, name, picture, providerIdentifier }: any) => ({
  id,
  name,
  picture,
  identifier: providerIdentifier,
});

const trends = {
  rising: [
    { query: 'kick serve', growth: 41250 },
    { query: 'Tennis Serve', growth: 9000 },
    { query: 'serve toss', growth: 5000 },
  ],
  top: ['tennis serve', 'serve toss', 'slow motion serve'],
  cost: 0.011,
};

const setup = (
  scoreHook = jest.fn(async () => answer as any),
  breakDownFormat = jest.fn(async () => breakdown as any),
  checkAnalytics = jest.fn(async () => [] as any[]),
  scoreAd = jest.fn(async (_picture: string) => adScore as any),
  youtubeTrends = jest.fn(async () => trends as any),
  enabled = true,
  published: { views?: number; shares?: number; days?: number }[] = [],
  scores = {
    create: jest.fn(async (_org: string, lines: any[]) =>
      lines.map((line, index) => ({ id: `s${index}`, ...line }))
    ),
    link: jest.fn(async () => true),
    getForPosts: jest.fn(async () => [] as any[]),
    getWaiting: jest.fn(async () => [] as any[]),
  },
  planTier = jest.fn(async () => 'FREE'),
  hasActivePro?: () => Promise<boolean>
) => ({
  service: new ToolsService(
    { scoreHook, breakDownFormat, scoreAd } as any,
    {
      getIntegrationsList: async (org: string) =>
        org === 'org' ? channels.filter((found) => !found.deletedAt) : [],
      getIntegrationById: async (org: string, id: string) =>
        (org === 'org' && channels.find((found) => found.id === id)) || null,
      checkAnalytics,
    } as any,
    {
      getSocialIntegration: (identifier: string) =>
        ['tiktok', 'instagram'].includes(identifier)
          ? { gradeAccount: true }
          : identifier === 'youtube'
          ? {}
          : undefined,
      getGradeAccountPlatforms: () => ['TikTok', 'Instagram'],
    } as any,
    { youtubeTrends, enabled: () => enabled } as any,
    {
      getPublishedPosts: async (
        org: string,
        integration: string,
        _from: Date,
        to: Date
      ) =>
        org === 'org' && integration === 'tiktok'
          ? published
              .map((_post, index) => ({
                id: String(index),
                content: `<p>Post ${index}</p><p>More words</p>`,
                publishDate:
                  _post.days === undefined
                    ? new Date('2026-12-01')
                    : new Date(Date.now() - _post.days * 24 * 3600 * 1000),
                releaseURL: `https://tiktok.test/${index}`,
              }))
              .filter((post) => post.publishDate <= to)
          : [],
      checkPostAnalytics: async (_org: string, id: string) => {
        const { views, shares } = published[Number(id)];
        return [
          ...(views === undefined ? [] : [metric('Views', views)]),
          ...(shares === undefined ? [] : [metric('Shares', shares)]),
        ];
      },
    } as any,
    scores as any,
    { planTier, hasActivePro, enabled: () => !!hasActivePro } as any,
    { getSubscriptionByOrganizationId: async (): Promise<null> => null } as any
  ),
  scores,
  planTier,
  scoreHook,
  breakDownFormat,
  checkAnalytics,
  scoreAd,
  youtubeTrends,
});

const platforms = ['TikTok', 'Instagram'];
const grade = { channels: [channels[0], channels[1]].map(channel), platforms };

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
    await expect(
      service.linkHook('org', 's0', { posts: ['p'] })
    ).rejects.toMatchObject(status(404));
    await expect(
      service.hookResults(org, { integration: 'tiktok' })
    ).rejects.toMatchObject(status(404));
    await expect(service.breakDownFormat('org', body)).rejects.toMatchObject(
      status(404)
    );
    await expect(service.scoreAd('org')).rejects.toMatchObject(status(404));
    await expect(
      service.gradeAccount(org, { integration: 'tiktok' })
    ).rejects.toMatchObject(status(404));
    await expect(
      service.whatNext(org, { integration: 'tiktok' })
    ).rejects.toMatchObject(status(404));
    await expect(
      service.findRisingTopics('org', { niche: 'tennis serve', period: '90' })
    ).rejects.toMatchObject(status(404));
    expect(scoreHook).not.toHaveBeenCalled();
  });

  it('scores a line and gives the three best versions, best first', async () => {
    const { service, scoreHook, scores } = setup();

    const result = await service.testHook('org', {
      line: '  Here are some tips  ',
    });

    expect(scoreHook).toHaveBeenCalledWith('Here are some tips');
    expect(result).toEqual({
      id: 's0',
      line: 'Here are some tips',
      score: 38,
      reason: 'No number and no result.',
      stronger: [
        {
          id: 's1',
          line: 'Three things slow cooks do',
          score: 100,
          works: false,
        },
        {
          id: 's2',
          line: 'I cook dinner in [9 minutes]',
          score: 91,
          works: false,
        },
        { id: 's3', line: 'Stop chopping first', score: 79, works: false },
      ],
      pro: false,
      left: 4,
      limit: 5,
    });
    expect(scores.create.mock.calls[0][1].map(({ kind }: any) => kind)).toEqual(
      ['howTo', 'statement', 'statement', 'question']
    );
  });

  it('gives a Free workspace 5 scores a month, each workspace its own', async () => {
    const { service, scoreHook } = setup();
    for (let i = 0; i < 5; i++) {
      await service.testHook('org', { line: 'A line' });
    }

    expect(await service.getTools('org')).toEqual({
      hookTest: { left: 0, limit: 5, pro: false },
      format: { left: 5, limit: 5 },
      rising: { left: 5, limit: 5 },
      ad: { left: 5, limit: 5 },
      grade,
    });
    await expect(
      service.testHook('org', { line: 'A line' })
    ).rejects.toMatchObject(status(429));
    expect(scoreHook).toHaveBeenCalledTimes(5);
    expect([...mockRedis.keys()][0]).toMatch(/^hookTests:org:\d{4}-\d{2}$/);
    expect(await service.getTools('other')).toEqual({
      hookTest: { left: 5, limit: 5, pro: false },
      format: { left: 5, limit: 5 },
      rising: { left: 5, limit: 5 },
      ad: { left: 5, limit: 5 },
      grade: { channels: [], platforms },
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
      hookTest: { left: 5, limit: 5, pro: false },
      format: { left: 5, limit: 5 },
      rising: { left: 5, limit: 5 },
      ad: { left: 5, limit: 5 },
      grade,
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
      hookTest: { left: 4, limit: 5, pro: false },
      format: { left: 5, limit: 5 },
      rising: { left: 5, limit: 5 },
      ad: { left: 5, limit: 5 },
      grade,
    });
  });

  it('gives the format of a video and a script for the idea', async () => {
    const { service, breakDownFormat } = setup();

    const result = await service.breakDownFormat('org', {
      words: `  ${body.words}  `,
      idea: body.idea,
    });

    expect(breakDownFormat).toHaveBeenCalledWith(body.words, body.idea);
    expect(result).toEqual({
      name: 'Mistake then fix',
      why: breakdown.why,
      beats: [
        {
          part: 'Hook',
          does: 'Names a mistake.',
          line: 'You plan meals wrong',
        },
        { part: 'Fix', does: 'Shows the fix.', line: 'Paste one link instead' },
      ],
      left: 4,
      limit: 5,
    });
  });

  it('gives a workspace 5 breakdowns a day, apart from its hook tests', async () => {
    const { service, breakDownFormat } = setup();
    for (let i = 0; i < 5; i++) {
      await service.breakDownFormat('org', body);
    }

    await expect(service.breakDownFormat('org', body)).rejects.toMatchObject(
      status(429)
    );
    expect(breakDownFormat).toHaveBeenCalledTimes(5);
    expect(await service.getTools('org')).toEqual({
      hookTest: { left: 5, limit: 5, pro: false },
      format: { left: 0, limit: 5 },
      rising: { left: 5, limit: 5 },
      ad: { left: 5, limit: 5 },
      grade,
    });
  });

  it('counts a breakdown whose answer was cut off', async () => {
    const { service } = setup(
      undefined,
      jest.fn(async () => {
        throw new LengthFinishReasonError();
      })
    );

    await expect(service.breakDownFormat('org', body)).rejects.toMatchObject(
      status(500)
    );
    expect((await service.getTools('org')).format).toEqual({
      left: 4,
      limit: 5,
    });
  });

  it('refuses a breakdown with fewer than two parts', async () => {
    const { service } = setup(
      undefined,
      jest.fn(async () => ({
        ...breakdown,
        beats: breakdown.beats.slice(0, 1),
      }))
    );

    await expect(service.breakDownFormat('org', body)).rejects.toMatchObject(
      status(500)
    );
  });

  it('scores an ad with the sum of its parts, and sends a small jpeg without the camera data', async () => {
    const { service, scoreAd } = setup();
    const file = await picture(3000, 1500)
      .withExif({ IFD0: { Artist: 'Andy' } })
      .png()
      .toBuffer();

    expect(await service.scoreAd('org', file)).toEqual({
      score: 43,
      format: 'usVsThem',
      parts: [
        { key: 'stop', points: 14, note: 'A note.' },
        { key: 'clear', points: 20, note: 'A note.' },
        { key: 'offer', points: 9, note: 'A note.' },
        { key: 'trust', points: 0, note: 'A note.' },
        { key: 'next', points: 0, note: 'A note.' },
      ],
      verdict: 'It is clear, but nobody knows what to do next.',
      fixes: [
        { part: 'stop', title: 'Make the headline bigger', text: 'Do it.' },
        { part: 'next', title: 'Add a button', text: 'Do it.' },
        { part: 'trust', title: 'Third', text: 'Do it.' },
      ],
      left: 4,
      limit: 5,
    });
    const [start, sent] = scoreAd.mock.calls[0][0].split(',');
    expect(start).toBe('data:image/jpeg;base64');
    const seen = await sharp(Buffer.from(sent, 'base64')).metadata();
    expect(seen).toMatchObject({ format: 'jpeg', width: 1536, height: 768 });
    expect(seen.exif).toBeUndefined();
  });

  it('refuses a file that is not a picture without using a try', async () => {
    const { service, scoreAd } = setup();
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'
    );
    const gif = await picture(9, 9).gif().toBuffer();

    for (const file of [undefined, Buffer.from('hello'), svg, gif]) {
      await expect(service.scoreAd('org', file)).rejects.toMatchObject(
        status(400)
      );
    }
    expect(scoreAd).not.toHaveBeenCalled();
    expect((await service.getTools('org')).ad).toEqual({ left: 5, limit: 5 });
  });

  it('gives a workspace 5 ad scores a day', async () => {
    const { service, scoreAd } = setup();
    const file = await picture(9, 9).webp().toBuffer();
    for (let i = 0; i < 5; i++) {
      await service.scoreAd('org', file);
    }

    await expect(service.scoreAd('org', file)).rejects.toMatchObject(
      status(429)
    );
    expect(scoreAd).toHaveBeenCalledTimes(5);
  });

  it('counts an ad score that came back without its parts', async () => {
    const { service } = setup(
      undefined,
      undefined,
      undefined,
      jest.fn(async () => ({ ...adScore, trust: undefined }))
    );

    await expect(
      service.scoreAd('org', await picture(9, 9).png().toBuffer())
    ).rejects.toMatchObject(status(500));
    expect((await service.getTools('org')).ad).toEqual({ left: 4, limit: 5 });
  });

  it('finds rising topics, without the niche itself or one topic twice', async () => {
    const { service, youtubeTrends } = setup();

    expect(
      await service.findRisingTopics('org', {
        niche: 'tennis serve',
        period: '90',
      })
    ).toEqual({
      niche: 'tennis serve',
      period: '90',
      rising: [
        { query: 'kick serve', growth: 41250, breakout: true },
        { query: 'serve toss', growth: 5000, breakout: false },
      ],
      popular: ['slow motion serve'],
      left: 4,
      limit: 5,
    });
    expect(youtubeTrends).toHaveBeenCalledWith('tennis serve', '90', undefined);
  });

  it('pays once for the same topics, and again for another country', async () => {
    const { service, youtubeTrends } = setup();
    await service.findRisingTopics('org', {
      niche: 'tennis serve',
      period: '90',
    });

    expect(
      await service.findRisingTopics('other', {
        niche: 'Tennis serve',
        period: '90',
      })
    ).toMatchObject({ niche: 'Tennis serve', left: 5 });
    expect(youtubeTrends).toHaveBeenCalledTimes(1);

    await service.findRisingTopics('org', {
      niche: 'tennis serve',
      period: '90',
      market: 'th',
    });
    expect(youtubeTrends).toHaveBeenLastCalledWith('tennis serve', '90', 'th');
    await service.findRisingTopics('org', {
      niche: 'tennis serve',
      period: '365',
    });
    expect(youtubeTrends).toHaveBeenCalledTimes(3);
    expect((await service.getTools('org')).rising).toEqual({
      left: 2,
      limit: 5,
    });
  });

  it('gives back a topic search that failed, and keeps nothing of it', async () => {
    const { service } = setup(
      undefined,
      undefined,
      undefined,
      undefined,
      jest.fn(async () => {
        throw new Error('timeout');
      })
    );

    await expect(
      service.findRisingTopics('org', { niche: 'tennis serve', period: '90' })
    ).rejects.toMatchObject(status(424));
    expect((await service.getTools('org')).rising?.left).toBe(5);
    expect([...mockRedis.keys()]).toHaveLength(1);
  });

  it('counts a failed topic search that may have been billed', async () => {
    for (const err of [
      new DataforseoError('timed out', 0),
      new DataforseoError('no lists', 40501, 0.011),
    ]) {
      mockRedis.clear();
      const { service } = setup(
        undefined,
        undefined,
        undefined,
        undefined,
        jest.fn(async () => {
          throw err;
        })
      );
      await expect(
        service.findRisingTopics('org', { niche: 'tennis serve', period: '90' })
      ).rejects.toMatchObject(status(424));
      expect((await service.getTools('org')).rising?.left).toBe(4);
    }
  });

  it('stops after 5 new topic searches a day', async () => {
    const { service, youtubeTrends } = setup();
    for (let i = 0; i < 5; i++) {
      await service.findRisingTopics('org', {
        niche: `niche ${i}`,
        period: '90',
      });
    }

    await expect(
      service.findRisingTopics('org', { niche: 'one more', period: '90' })
    ).rejects.toMatchObject(status(429));
    expect(youtubeTrends).toHaveBeenCalledTimes(5);
  });

  it('leaves rising topics out without a source of trends', async () => {
    const { service, youtubeTrends } = setup(
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      false
    );

    expect((await service.getTools('org')).rising).toBeNull();
    await expect(
      service.findRisingTopics('org', { niche: 'tennis serve', period: '90' })
    ).rejects.toMatchObject(status(503));
    expect(youtubeTrends).not.toHaveBeenCalled();
  });

  it('grades a channel from what a hundred viewers did', async () => {
    const { service, checkAnalytics } = setup(
      undefined,
      undefined,
      jest.fn(async () => [
        metric('Followers', 900),
        metric('Total Likes', 99999),
        metric('Views', 4000, '6000'),
        metric('Recent Likes', 520),
        metric('Recent Comments', 9),
        metric('Recent Shares', 4),
      ])
    );

    expect(await service.gradeAccount(org, { integration: 'tiktok' })).toEqual({
      views: 10000,
      grade: 'C',
      subjects: [
        { key: 'likes', per100: 5.2, grade: 'A' },
        { key: 'comments', per100: 0.09, grade: 'D' },
        { key: 'shares', per100: 0.04, grade: 'F' },
      ],
    });
    expect(checkAnalytics).toHaveBeenCalledWith(org, 'tiktok', '30');
  });

  it('grades only on the numbers a platform gives', async () => {
    const { service } = setup(
      undefined,
      undefined,
      jest.fn(async () => [metric('Views', 200), metric('Likes', 7)])
    );

    expect(await service.gradeAccount(org, { integration: 'insta' })).toEqual({
      views: 200,
      grade: 'B',
      subjects: [{ key: 'likes', per100: 3.5, grade: 'B' }],
    });
  });

  it('gives no grade to a channel with too few views', async () => {
    const { service } = setup(
      undefined,
      undefined,
      jest.fn(async () => [metric('Views', 99), metric('Likes', 50)])
    );

    expect(await service.gradeAccount(org, { integration: 'tiktok' })).toEqual({
      views: 99,
      grade: null,
      subjects: [],
    });
  });

  it('says so when the platform gave no numbers at all', async () => {
    const { service } = setup();

    await expect(
      service.gradeAccount(org, { integration: 'tiktok' })
    ).rejects.toMatchObject(status(424));
  });

  it('does not grade a platform that does not allow it, a channel that is off or gone, or one of another workspace', async () => {
    const { service, checkAnalytics } = setup();

    for (const integration of ['tube', 'off', 'gone', 'nothing']) {
      await expect(
        service.gradeAccount(org, { integration })
      ).rejects.toMatchObject(status(404));
    }
    await expect(
      service.gradeAccount({ id: 'other' } as any, { integration: 'tiktok' })
    ).rejects.toMatchObject(status(404));
    expect(checkAnalytics).not.toHaveBeenCalled();
  });

  const next = (published: { views?: number; shares?: number }[]) =>
    setup(
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      true,
      published
    ).service.whatNext(org, { integration: 'tiktok' });
  // eight ordinary posts: 1,000 views and 2 shares each
  const ordinary = Array.from({ length: 8 }, () => ({
    views: 1000,
    shares: 2,
  }));

  it('marks each post against what is usual for its own channel', async () => {
    const result = await next([
      ...ordinary,
      { views: 2000, shares: 0 },
      { views: 1999, shares: 40 },
      { views: 600, shares: 30 },
      // shared a lot, but by four people
      { views: 200, shares: 4 },
      { views: 500, shares: 0 },
      { views: 501, shares: 0 },
      { views: 400 },
    ]);

    expect(result).toMatchObject({
      usual: { views: 1000 },
      missing: 0,
      unread: 0,
    });
    expect(result.posts[0]).toEqual({
      id: '8',
      hook: 'Post 8',
      publishDate: '2026-12-01T00:00:00.000Z',
      url: 'https://tiktok.test/8',
      views: 2000,
      shares: 0,
      mark: 'repeat',
    });
    expect(
      result.posts
        .filter(({ views }) => views !== 1000)
        .map(({ views, mark }) => [views, mark])
    ).toEqual([
      [2000, 'repeat'],
      [1999, null],
      [600, 'newHook'],
      [501, null],
      [500, 'stop'],
      [400, null],
      [200, null],
    ]);
    expect(
      result.posts
        .filter(({ views }) => views === 1000)
        .every(({ mark }) => mark === null)
    ).toBe(true);
  });

  it('never calls a post with few views a hit, however small the channel', async () => {
    const result = await next([
      ...Array.from({ length: 10 }, () => ({ views: 100, shares: 0 })),
      { views: 900, shares: 0 },
    ]);

    expect(result.posts[0]).toMatchObject({ views: 900, mark: null });
  });

  it('marks nothing before there are ten posts with numbers', async () => {
    const result = await next([...ordinary, { views: 90000, shares: 900 }, {}]);

    expect(result).toMatchObject({ missing: 1, unread: 1 });
    expect(result.posts).toHaveLength(9);
    expect(result.posts.every(({ mark }) => mark === null)).toBe(true);
  });

  it('tells a channel with no posts apart from one it could not read', async () => {
    expect(await next([])).toEqual({
      usual: { views: 0, shares: 0 },
      missing: 10,
      unread: 0,
      posts: [],
    });
    mockRedis.clear();
    await expect(next([{}, {}])).rejects.toMatchObject(status(424));
  });

  it('asks the platform once for the same channel, and again after a failure', async () => {
    const published: { views?: number; shares?: number }[] = [{}];
    const { service } = setup(
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      true,
      published
    );
    const ask = () => service.whatNext(org, { integration: 'tiktok' });

    await expect(ask()).rejects.toMatchObject(status(424));
    published[0] = { views: 10, shares: 0 };
    const first = await ask();
    published[0] = { views: 99, shares: 0 };
    expect(await ask()).toEqual(JSON.parse(JSON.stringify(first)));
  });

  it('does not read the posts of a channel it may not grade, or of another workspace', async () => {
    const { service } = setup();

    for (const integration of ['tube', 'off', 'gone', 'nothing']) {
      await expect(
        service.whatNext(org, { integration })
      ).rejects.toMatchObject(status(404));
    }
    await expect(
      service.whatNext({ id: 'other' } as any, { integration: 'tiktok' })
    ).rejects.toMatchObject(status(404));
  });

  const pro = () => jest.fn(async () => 'PRO');
  const withPosts = (
    published: { views?: number; days?: number }[],
    scores: any = undefined,
    plan = pro()
  ) =>
    setup(
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      true,
      published,
      scores,
      plan
    );
  const saved = (posts: any[], waiting: any[] = []) => ({
    create: jest.fn(async (_org: string, lines: any[]) =>
      lines.map((line, index) => ({ id: `s${index}`, ...line }))
    ),
    link: jest.fn(async () => true),
    getForPosts: jest.fn(async () => posts),
    getWaiting: jest.fn(async () => waiting),
  });
  const linked = (id: number, kind: string, score: number) => ({
    line: `Line ${id}`,
    score,
    kind,
    createdAt: new Date('2026-01-01'),
    posts: [{ postId: String(id) }],
  });
  const tiktok = { integration: 'tiktok' };

  it('gives a Pro workspace 10 scores a day', async () => {
    const { service } = withPosts([]);
    for (let i = 0; i < 10; i++) {
      await service.testHook('org', { line: 'A line' });
    }

    await expect(
      service.testHook('org', { line: 'A line' })
    ).rejects.toMatchObject(status(429));
    expect((await service.getTools('org')).hookTest).toEqual({
      left: 0,
      limit: 10,
      pro: true,
    });
  });

  it.each([
    [false, 5],
    [true, 10],
  ])(
    'goes by the plan bought through Post0 billing (%s)',
    async (active, limit) => {
      // without a Stripe key the plan tier says Pro for everybody
      const { service } = setup(
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        true,
        [],
        undefined,
        pro(),
        async () => active
      );

      expect((await service.getTools('org')).hookTest).toEqual({
        left: limit,
        limit,
        pro: active,
      });
    }
  );

  it('counts a plan it cannot look up as Free', async () => {
    const { service } = withPosts(
      [],
      undefined,
      jest.fn(async () => {
        throw new Error('RevenueCat is down');
      })
    );

    expect((await service.getTools('org')).hookTest).toEqual({
      left: 5,
      limit: 5,
      pro: false,
    });
  });

  it('says so when a score cannot be linked to the posts', async () => {
    const { service, scores } = setup();
    await service.linkHook('org', 's0', { posts: ['p'] });
    expect(scores.link).toHaveBeenCalledWith('org', 's0', ['p']);

    scores.link.mockResolvedValueOnce(false);
    await expect(
      service.linkHook('org', 'other', { posts: ['p'] })
    ).rejects.toMatchObject(status(404));
  });

  it('holds the real views against the usual ones, without posts under 7 days', async () => {
    const { service, scores } = withPosts(
      [
        { views: 9999, days: 5 },
        { views: 2300, days: 8 },
        { views: 1000, days: 9 },
        { views: 1000, days: 10 },
        { views: 1000, days: 11 },
        { views: 400, days: 12 },
      ],
      saved(
        [
          { ...linked(1, 'question', 78), line: 'Post [number]' },
          // copied by hand into a post that came later, and one that was first
          { ...linked(0, 'news', 30), line: 'Post 5', posts: [] },
          {
            ...linked(0, 'news', 99),
            line: 'Post 4',
            posts: [],
            createdAt: new Date(),
          },
        ],
        [
          {
            id: 'w',
            publishDate: new Date('2026-12-29T10:00:00Z'),
            hookScore: { hookScore: { line: 'New', score: 70 } },
          },
        ]
      ),
      jest.fn(async () => 'FREE')
    );

    const result = await service.hookResults(org, tiktok);

    expect(result).toMatchObject({
      usual: 1000,
      lessons: null,
      waiting: [
        {
          id: 'w',
          line: 'New',
          score: 70,
          readyAt: '2027-01-05T10:00:00.000Z',
        },
      ],
    });
    expect(
      result.posts.map(({ line, score, views, times }) => [
        line,
        score,
        views,
        times,
      ])
    ).toEqual([
      ['Post 1', 78, 2300, 2.3],
      ['Post 5', 30, 400, 0.4],
    ]);
    expect(result.posts[0]).not.toHaveProperty('kind');
    expect(scores.getForPosts.mock.calls[0]).toEqual([
      'org',
      ['1', '2', '3', '4', '5'],
      ['Post 1', 'Post 2', 'Post 3', 'Post 4', 'Post 5'],
    ]);
  });

  it('does not compare with fewer than 5 settled posts', async () => {
    const { service } = withPosts(
      [{ views: 500 }, { views: 700 }],
      saved([linked(0, 'news', 30)])
    );

    const result = await service.hookResults(org, tiktok);

    expect(result.usual).toBeNull();
    expect(result.posts[0]).toMatchObject({ views: 500, times: null });
    expect(result.lessons).toEqual({
      missing: 9,
      kinds: [],
      best: null,
      worst: null,
      scores: null,
    });
  });

  it('learns which kind of line works, and marks it in the next score', async () => {
    const views = [3000, 3200, 2800, 1000, 1100, 1000, 1000, 500, 600, 550];
    const kinds = [
      ...Array(3).fill('question'),
      ...Array(4).fill('howTo'),
      ...Array(3).fill('news'),
    ];
    const { service } = withPosts(
      views.map((count) => ({ views: count })),
      saved(kinds.map((kind, id) => linked(id, kind, id < 5 ? 75 : 40)))
    );

    expect((await service.hookResults(org, tiktok)).lessons).toEqual({
      missing: 0,
      kinds: [
        { kind: 'question', posts: 3, views: 3000, times: 3 },
        { kind: 'howTo', posts: 4, views: 1000, times: 1 },
        { kind: 'news', posts: 3, views: 550, times: 0.6 },
      ],
      best: 'question',
      worst: 'news',
      scores: {
        high: { posts: 5, views: 2800, times: 2.8 },
        low: { posts: 5, views: 600, times: 0.6 },
      },
    });
    expect(
      (await service.testHook('org', { line: 'A line' })).stronger.map(
        ({ works }) => works
      )
    ).toEqual([false, false, true]);
  });

  it('does not show the results of another workspace or a channel it may not read', async () => {
    const { service } = withPosts([{ views: 1 }]);

    await expect(
      service.hookResults(org, { integration: 'tube' })
    ).rejects.toMatchObject(status(404));
    await expect(
      service.hookResults({ id: 'other' } as any, tiktok)
    ).rejects.toMatchObject(status(404));
  });
});
