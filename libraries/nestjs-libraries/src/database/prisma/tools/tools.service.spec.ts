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
  stronger: [
    { line: 'Stop chopping first', score: 79 },
    { line: ' I cook dinner in [9 minutes] ', score: 91 },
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
  published: { views?: number; shares?: number }[] = []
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
      getPublishedPosts: async (org: string, integration: string) =>
        org === 'org' && integration === 'tiktok'
          ? published.map((_post, index) => ({
              id: String(index),
              content: `<p>Post ${index}</p><p>More words</p>`,
              publishDate: new Date('2026-12-01'),
              releaseURL: `https://tiktok.test/${index}`,
            }))
          : [],
      checkPostAnalytics: async (_org: string, id: string) => {
        const { views, shares } = published[Number(id)];
        return [
          ...(views === undefined ? [] : [metric('Views', views)]),
          ...(shares === undefined ? [] : [metric('Shares', shares)]),
        ];
      },
    } as any
  ),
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
      format: { left: 5, limit: 5 },
      rising: { left: 5, limit: 5 },
      ad: { left: 5, limit: 5 },
      grade,
    });
    await expect(
      service.testHook('org', { line: 'A line' })
    ).rejects.toMatchObject(status(429));
    expect(scoreHook).toHaveBeenCalledTimes(10);
    expect(await service.getTools('other')).toEqual({
      hookTest: { left: 10, limit: 10 },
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
      hookTest: { left: 10, limit: 10 },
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
      hookTest: { left: 9, limit: 10 },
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
      hookTest: { left: 10, limit: 10 },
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
      publishDate: new Date('2026-12-01'),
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
});
