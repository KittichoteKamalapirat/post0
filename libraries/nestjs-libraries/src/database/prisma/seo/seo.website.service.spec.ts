import 'reflect-metadata';
import dayjs from 'dayjs';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { DataforseoError } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import {
  LoadSeoWebsiteDto,
  SeoWebsiteNumbers,
  UpdateSeoWebsiteDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { SeoLookupService } from './seo.lookup.service';
import { SeoRankTrackerService } from './seo.rank.tracker.service';
import { SeoRepository } from './seo.repository';
import { SeoService } from './seo.service';
import { seoMemory } from './seo.website.memory';
import { SeoWebsiteService } from './seo.website.service';

const mockStore = new Map<string, unknown>();
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    set: async (key: string, value: unknown, ...options: unknown[]) => {
      if (options.includes('NX') && mockStore.has(key)) {
        return null;
      }
      mockStore.set(key, value);
      return 'OK';
    },
    incr: async (key: string) => {
      mockStore.set(key, ((mockStore.get(key) as number) || 0) + 1);
      return mockStore.get(key);
    },
    expire: async () => 1,
    del: async (key: string) => mockStore.delete(key),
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

const numbers = (keywords: number, visits = keywords * 3) => ({
  keywords,
  top3: 1,
  from4To10: 2,
  from11To20: 3,
  from21To100: keywords - 6,
  visits,
});
const month = (value: string, counted: SeoWebsiteNumbers) => ({
  month: new Date(`${value}-01T00:00:00Z`),
  ...counted,
});
const NOW = '2026-12-15T12:00:00Z';
const SEARCHES = [
  { keyword: 'post scheduler', position: 12, volume: 480 },
];
const acme = { domain: 'acme.com', market: 'gb' as const };

const setup = ({ configured = true, bought = 0, pro = true } = {}) => {
  const db = seoMemory();
  db.workspace('org');
  db.workspace('other');
  const model = { model: db.models } as never;
  const repository = new SeoRepository(
    model,
    model,
    model,
    model,
    model,
    db.transaction as never,
    model,
    model,
    model
  );
  const provider = {
    enabled: () => configured,
    websiteHistory: jest.fn(async () => ({
      months: [
        month('2026-10', numbers(80)),
        month('2026-11', numbers(90)),
        month('2026-12', numbers(100)),
      ],
      cost: 0.1344,
    })),
    websiteNumbers: jest.fn(async () => ({
      months: [month('2026-12', numbers(112))],
      cost: 0.01212,
    })),
    websiteSearches: jest.fn(async () => ({
      searches: SEARCHES,
      cost: 0.018,
    })),
  };
  const subscription = {
    usedCredits: async (org: string, from: dayjs.Dayjs) =>
      db.data.credits
        .filter(
          (p) => p.organizationId === org && !dayjs(p.createdAt).isBefore(from)
        )
        .reduce((sum, p) => sum + p.credits, 0),
    extraCredits: async () => ({ extra: bought, covered: 0 }),
    chargeCredits: jest.fn(
      async (id: string, org: string, _type: string, credits: number) => {
        db.data.credits.push({
          id,
          organizationId: org,
          credits,
          createdAt: new Date(),
        });
      }
    ),
  };
  const seo = new SeoService(
    repository,
    provider as never,
    subscription as never,
    { enabled: () => true, hasActivePro: async () => pro } as never,
    {} as never
  );
  const lookups = new SeoLookupService(
    repository,
    seo,
    provider as never,
    subscription as never
  );
  const service = new SeoWebsiteService(
    repository,
    seo,
    lookups,
    provider as never
  );
  const spent = (org = 'org') =>
    db.data.credits
      .filter((p) => p.organizationId === org)
      .reduce((sum, p) => sum + p.credits, 0);

  return {
    service,
    repository,
    seo,
    lookups,
    provider,
    subscription,
    db,
    spent,
  };
};

beforeEach(() => {
  mockStore.clear();
  jest.useFakeTimers().setSystemTime(new Date(NOW));
  process.env.POST0_SEO_ENABLED = 'true';
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const other = { domain: 'other.com', market: 'gb' as const };

describe('loading a website’s numbers', () => {
  it('loads this month only the first time, for 4 credits', async () => {
    const { service, provider, db, spent } = setup();

    await service.load('org', acme);

    expect(provider.websiteNumbers).toHaveBeenCalledWith('acme.com', 'gb');
    expect(provider.websiteHistory).not.toHaveBeenCalled();
    expect(provider.websiteSearches).toHaveBeenCalledWith(
      'acme.com',
      'gb',
      []
    );
    expect(spent()).toBe(4);
    expect(db.data.seoSiteSnapshot).toEqual([
      expect.objectContaining({
        searches: JSON.stringify(SEARCHES),
        searchesAt: new Date(NOW),
        organizationId: 'org',
        domain: 'acme.com',
        market: 'gb',
        keywords: 112,
        source: 'live',
        lookupId: db.data.seoLookup[0].id,
      }),
    ]);
    expect(db.data.seoLookup).toEqual([
      expect.objectContaining({
        kind: 'website',
        status: 'done',
        credits: 4,
        cost: expect.closeTo(0.03012, 10),
        reportDue: false,
        // the months are kept as snapshots, which go when the channel data does
        result: null,
      }),
    ]);
    // the weekly update is off until the customer turns it on
    expect(db.data.seoWebsite).toEqual([
      expect.objectContaining({ ...acme, nextRunAt: null }),
    ]);
  });

  it('loads the past 12 months when asked, for 17 credits, over the same month', async () => {
    const { service, provider, db, spent } = setup();
    await service.load('org', acme);

    await service.loadHistory('org', acme);

    expect(provider.websiteHistory).toHaveBeenCalledWith('acme.com', 'gb');
    expect(provider.websiteSearches).toHaveBeenCalledTimes(1);
    expect(spent()).toBe(21);
    expect(db.data.seoSiteSnapshot).toHaveLength(3);
    // the history writes over this month, not over the list read with it
    expect(
      db.data.seoSiteSnapshot.filter((p) => p.searches).map((p) => p.keywords)
    ).toEqual([100]);
    expect(
      db.data.seoSiteSnapshot.find((p) => p.keywords === 100)
    ).toMatchObject({
      source: 'history',
      month: new Date('2026-12-01T00:00:00Z'),
    });
  });

  it('always charges what the card said, through a change of website and back', async () => {
    const { service, spent } = setup();
    const charges = async (press: () => Promise<unknown>) => {
      const before = spent();
      await press();
      return spent() - before;
    };
    const prices = async () => (await service.get('org')).prices;

    expect(await charges(() => service.load('org', acme))).toBe(4);
    expect(await prices()).toEqual({ load: 4, history: 17 });
    expect(await charges(() => service.loadHistory('org', acme))).toBe(17);
    expect(await prices()).toEqual({ load: 4, history: null });

    expect(await charges(() => service.load('org', other))).toBe(4);
    expect(await prices()).toEqual({ load: 4, history: 17 });

    // the months of the first one are still stored
    expect(await charges(() => service.load('org', acme))).toBe(4);
    expect(await prices()).toEqual({ load: 4, history: null });
  });

  it('does not sell the past 12 months again for a website that had fewer', async () => {
    const { service, provider, spent } = setup();
    // the provider has three months of it
    await service.loadHistory('org', acme);

    await expect(service.loadHistory('org', acme)).rejects.toMatchObject({
      ...status(400),
      message: 'You already have the past 12 months. Nothing was charged.',
    });
    jest.setSystemTime(new Date('2027-01-15T12:00:00Z'));

    expect((await service.get('org')).prices.history).toBeNull();
    expect(provider.websiteHistory).toHaveBeenCalledTimes(1);
    expect(spent()).toBe(17);
  });

  it('offers the past 12 months again once months are missing', async () => {
    const { service } = setup();
    await service.loadHistory('org', acme);

    jest.setSystemTime(new Date('2027-03-15T12:00:00Z'));

    expect((await service.get('org')).prices.history).toBe(17);
  });

  it('offers nothing when every month before this one is stored', async () => {
    const { service, db } = setup();
    await service.load('org', acme);
    for (let back = 1; back <= 11; back++) {
      db.data.seoSiteSnapshot.push({
        organizationId: 'org',
        ...acme,
        month: new Date(Date.UTC(2026, 11 - back, 1)),
        ...numbers(100),
        historyAt: null,
        updatedAt: new Date(),
      });
    }

    expect((await service.get('org')).prices.history).toBeNull();
    await expect(service.loadHistory('org', acme)).rejects.toMatchObject(
      status(400)
    );
  });

  it('charges a double press of the history once', async () => {
    const { service, provider, spent } = setup();

    await Promise.allSettled([
      service.loadHistory('org', acme),
      service.loadHistory('org', acme),
    ]);

    expect(provider.websiteHistory).toHaveBeenCalledTimes(1);
    expect(spent()).toBe(17);
  });

  it.each([
    [
      'fails',
      () => Promise.reject(new DataforseoError('down', 50000, 0.012)),
      'We could not read the numbers. Nothing was charged. Please try again later.',
    ],
    [
      'has nothing',
      async () => ({ months: [], cost: 0.012 }),
      'We found no Google search numbers for this website yet. You were not charged.',
    ],
  ])(
    'charges nothing and says why when the provider %s',
    async (_, answer, error) => {
      const { service, provider, db, spent } = setup();
      provider.websiteNumbers.mockImplementation(answer);

      // a load has no result screen, so the press itself has to say it
      await expect(service.load('org', acme)).rejects.toMatchObject({
        ...status(422),
        message: error,
      });

      expect(spent()).toBe(0);
      expect(provider.websiteSearches).not.toHaveBeenCalled();
      expect(db.data.seoSiteSnapshot).toEqual([]);
      expect(db.data.seoWebsite).toEqual([]);
      expect(db.data.seoLookup).toEqual([
        expect.objectContaining({
          status: 'failed',
          error,
          cost: 0.012,
        }),
      ]);
    }
  );

  const nothing = {
    keywords: 0,
    top3: 0,
    from4To10: 0,
    from11To20: 0,
    from21To100: 0,
    visits: 0,
  };

  it('charges nothing for 12 months of zeros', async () => {
    const { service, provider, db, spent } = setup();
    provider.websiteHistory.mockResolvedValue({
      months: [month('2026-10', nothing), month('2026-11', nothing)],
      cost: 0.1344,
    });

    await expect(service.loadHistory('org', acme)).rejects.toMatchObject({
      ...status(422),
      message:
        'We found no Google search numbers for this website in the past 12 months. You were not charged.',
    });

    expect(spent()).toBe(0);
    expect(db.data.seoSiteSnapshot).toEqual([]);
  });

  it('charges nothing for zeros the first time a website is loaded', async () => {
    const { service, provider, db, spent } = setup();
    provider.websiteNumbers.mockResolvedValue({
      months: [month('2026-12', nothing)],
      cost: 0.012,
    });

    await expect(service.load('org', acme)).rejects.toMatchObject({
      ...status(422),
      message:
        'We found no Google search numbers for this website yet. You were not charged.',
    });

    expect(spent()).toBe(0);
    expect(db.data.seoWebsite).toEqual([]);
  });

  it('keeps a real zero for a website that had numbers', async () => {
    const { service, provider, db, spent } = setup();
    await service.load('org', acme);
    jest.setSystemTime(new Date('2026-12-15T12:11:00Z'));
    provider.websiteNumbers.mockResolvedValue({
      months: [month('2026-12', nothing)],
      cost: 0.012,
    });

    const loaded = await service.load('org', acme);

    // no searches to list, so only the numbers are paid for, and nothing failed
    expect(loaded).not.toMatchObject({ unread: expect.anything() });
    expect(provider.websiteSearches).toHaveBeenCalledTimes(1);
    expect(spent()).toBe(6);
    expect(db.data.seoSiteSnapshot[0].searches).toBe('[]');
    expect((await service.get('org')).points).toMatchObject([{ keywords: 0 }]);
  });

  it('charges nothing when nothing comes back for a website it has', async () => {
    const { service, provider, spent } = setup();
    await service.load('org', acme);
    jest.setSystemTime(new Date('2026-12-15T12:11:00Z'));
    provider.websiteNumbers.mockResolvedValue({ months: [], cost: 0.012 });

    await expect(service.load('org', acme)).rejects.toMatchObject(status(422));

    expect(spent()).toBe(4);
  });

  it('charges only for the numbers when the list of searches cannot be read', async () => {
    const { service, provider, db, spent } = setup();
    provider.websiteSearches.mockRejectedValue(
      new DataforseoError('unreadable', 0, 0.018)
    );

    const loaded = await service.load('org', acme);

    // the answer says so, so the card does not invite paying again in silence
    expect(loaded).toMatchObject({ unread: { credits: 2, price: 4 } });
    expect(spent()).toBe(2);
    expect(db.data.seoLookup[0]).toMatchObject({
      status: 'done',
      credits: 2,
      cost: expect.closeTo(0.03012, 10),
    });
    expect(db.data.seoSiteSnapshot[0]).toMatchObject({
      keywords: 112,
      searches: null,
      searchesAt: null,
    });
  });

  it('keeps the list it had when a new one cannot be read', async () => {
    const { service, provider, db } = setup();
    await service.load('org', acme);
    provider.websiteSearches.mockRejectedValue(
      new DataforseoError('unreadable', 0, 0.018)
    );
    jest.setSystemTime(new Date('2026-12-15T12:11:00Z'));

    await service.load('org', acme);

    expect(db.data.seoSiteSnapshot[0].searches).toBe(JSON.stringify(SEARCHES));
  });

  it('asks where the searches marked done rank now', async () => {
    const { service, provider, db } = setup();
    const done = (
      key: string,
      organizationId = 'org',
      doneAt = new Date(NOW)
    ) => db.data.seoPlanDone.push({ id: key, organizationId, key, doneAt });
    done('page_two:acme.com:gb:post scheduler');
    done('page_two:acme.com:us:another country');
    done(
      'page_two:acme.com:gb:long ago',
      'org',
      new Date('2026-06-01T00:00:00Z')
    );
    done('page_two:acme.com:gb:of somebody else', 'other');
    done('answer:Which app?');

    await service.load('org', acme);

    expect(provider.websiteSearches).toHaveBeenCalledWith('acme.com', 'gb', [
      'post scheduler',
    ]);
  });

  it('takes 3 tries at the past 12 months a day, as a failed one is free', async () => {
    const { service, provider } = setup();
    provider.websiteHistory.mockRejectedValue(
      new DataforseoError('down', 50000, 0.1344)
    );
    for (let press = 0; press < 3; press++) {
      await expect(service.loadHistory('org', acme)).rejects.toMatchObject(
        status(422)
      );
    }

    await expect(service.loadHistory('org', acme)).rejects.toMatchObject({
      ...status(429),
      message:
        'You asked for the past 12 months a lot today. Try again tomorrow.',
    });
    expect(provider.websiteHistory).toHaveBeenCalledTimes(3);
    // this month's numbers have a limit of their own
    await service.load('org', acme);
    await expect(service.loadHistory('other', acme)).rejects.toMatchObject(
      status(422)
    );

    jest.setSystemTime(new Date('2026-12-16T12:00:00Z'));
    await expect(service.loadHistory('org', acme)).rejects.toMatchObject(
      status(422)
    );
  });

  it('asks nothing when the credits do not cover it', async () => {
    const { service, provider, db } = setup({ pro: false });
    db.data.credits.push({
      id: 'used',
      organizationId: 'org',
      credits: 14,
      createdAt: new Date(),
    });

    await expect(service.loadHistory('org', acme)).rejects.toMatchObject(
      status(409)
    );
    expect(provider.websiteHistory).not.toHaveBeenCalled();
    expect(db.data.seoLookup).toEqual([]);
  });

  it('spends bought credits after the allowance', async () => {
    const { service, subscription, db } = setup({ pro: false, bought: 20 });
    db.data.credits.push({
      id: 'used',
      organizationId: 'org',
      credits: 20,
      createdAt: new Date(),
    });

    await service.loadHistory('org', acme);

    // 10 of the free allowance were left, the rest is bought
    expect(subscription.chargeCredits).toHaveBeenCalledWith(
      expect.any(String),
      'org',
      'seo_credits',
      17,
      10
    );
  });

  it('refuses a second load while one is running', async () => {
    const { service, db } = setup();
    db.data.seoLookup.push({
      id: 'running',
      organizationId: 'org',
      kind: 'website',
      status: 'running',
      createdAt: new Date(),
    });

    await expect(service.load('org', acme)).rejects.toMatchObject(status(429));
  });

  it('does not charge for the same load twice within a few minutes', async () => {
    const { service, provider, spent } = setup();
    await service.load('org', acme);
    jest.setSystemTime(new Date('2026-12-15T12:09:00Z'));

    await expect(service.load('org', acme)).rejects.toMatchObject({
      ...status(429),
      message:
        'These numbers were loaded a few minutes ago. You were not charged again.',
    });
    expect(provider.websiteNumbers).toHaveBeenCalledTimes(1);
    expect(spent()).toBe(4);
  });

  it.each([
    ['ten minutes later', '2026-12-15T12:11:00Z', acme],
    ['for another country', NOW, { ...acme, market: 'de' as const }],
    ['for another website', NOW, other],
  ])('loads again %s', async (_case, at, website) => {
    const { service, spent } = setup();
    await service.load('org', acme);
    jest.setSystemTime(new Date(at));

    await service.load('org', website);

    expect(spent()).toBe(8);
  });

  it('loads again at once when the list of searches did not come', async () => {
    const { service, provider, spent } = setup();
    provider.websiteSearches.mockRejectedValueOnce(
      new DataforseoError('unreadable', 0, 0.018)
    );
    await service.load('org', acme);

    await service.load('org', acme);

    expect(spent()).toBe(6);
  });

  it('is not there with SEO off, and cannot run without the provider', async () => {
    process.env.POST0_SEO_ENABLED = 'false';
    await expect(setup().service.load('org', acme)).rejects.toMatchObject(
      status(404)
    );
    await expect(setup().service.get('org')).rejects.toMatchObject(status(404));

    process.env.POST0_SEO_ENABLED = 'true';
    await expect(
      setup({ configured: false }).service.load('org', acme)
    ).rejects.toMatchObject(status(503));
  });
});

describe('a website’s lookup row', () => {
  it('is not a result to open or a rank check to track', async () => {
    const env = setup();
    await env.service.load('org', acme);
    const { id } = env.db.data.seoLookup[0];
    const tracking = new SeoRankTrackerService(
      env.repository,
      env.seo,
      env.lookups,
      env.provider as never,
      null!,
      env.service
    );

    await expect(env.lookups.getLookup('org', id)).rejects.toMatchObject(
      status(404)
    );
    await expect(
      tracking.start('org', { lookupId: id })
    ).rejects.toMatchObject(status(404));
  });

  it('gives back the credits of a load that was cut off', async () => {
    const env = setup();
    // the process dies with the provider's answer still on its way
    env.provider.websiteNumbers.mockImplementationOnce(
      () => new Promise<never>(() => undefined)
    );
    void env.service.load('org', acme);
    await jest.advanceTimersByTimeAsync(0);
    expect(env.spent()).toBe(4);

    jest.setSystemTime(new Date('2026-12-15T12:06:00Z'));
    await env.seo.closeCutOffLookups('org');

    expect(env.spent()).toBe(0);
    expect(env.db.data.seoLookup[0]).toMatchObject({
      status: 'failed',
      credits: 0,
    });
  });
});

describe('reading a website’s numbers', () => {
  it('says there is nothing before the first load', async () => {
    expect(await setup().service.get('org')).toEqual({
      site: null,
      points: [],
      change: {
        keywords: { previous: null, first: null },
        visits: { previous: null, first: null },
      },
      updatedAt: null,
      weekly: {
        on: false,
        available: false,
        nextRunAt: null,
        skipped: null,
        skippedAt: null,
      },
      prices: { load: 4, history: null },
      enabled: true,
    });
  });

  it('returns the months oldest first, with how they moved, and asks nobody', async () => {
    const { service, provider } = setup();
    await service.loadHistory('org', acme);
    provider.websiteHistory.mockClear();

    const read = await service.get('org');

    expect(read.site).toEqual(acme);
    expect(read.points.map((p) => [p.month, p.keywords, p.visits])).toEqual([
      ['2026-10-01T00:00:00.000Z', 80, 240],
      ['2026-11-01T00:00:00.000Z', 90, 270],
      ['2026-12-01T00:00:00.000Z', 100, 300],
    ]);
    expect(read.change.keywords).toEqual({
      previous: { by: 10, since: '2026-11-01T00:00:00.000Z' },
      first: { by: 20, since: '2026-10-01T00:00:00.000Z' },
    });
    expect(read.change.visits.previous).toEqual({
      by: 30,
      since: '2026-11-01T00:00:00.000Z',
    });
    expect(provider.websiteHistory).not.toHaveBeenCalled();
    expect(provider.websiteNumbers).not.toHaveBeenCalled();
  });

  it('shows a second workspace nothing of the first', async () => {
    const { service, db } = setup();
    await service.loadHistory('org', acme);

    expect(await service.get('other')).toMatchObject({
      site: null,
      points: [],
    });

    // the same website there is its own, and pays its own history
    await service.loadHistory('other', acme);
    expect(db.data.seoSiteSnapshot).toHaveLength(6);
    expect((await service.get('org')).points).toHaveLength(3);
  });
});

const status = (code: number) => ({ status: code });

// an hour before now
const DUE = '2026-12-15T11:00:00Z';

describe('the weekly update', () => {
  type Env = ReturnType<typeof setup>;
  const aiCheck = (env: Env, extra: object = {}, org = 'org') =>
    env.db.data.seoTracker.push({
      id: `ai-${org}`,
      organizationId: org,
      deletedAt: null,
      pausedReason: null,
      brand: 'Acme',
      domain: 'acme.com',
      questions: ['Which tool?', 'Which app?'],
      engines: ['chatgpt', 'gemini'],
      nextRunAt: new Date(),
      createdAt: new Date(),
      ...extra,
    });
  const rankTracking = (env: Env, extra: object = {}, org = 'org') =>
    env.db.data.seoRankTracker.push({
      id: `ranks-${org}`,
      organizationId: org,
      deletedAt: null,
      pausedReason: null,
      domain: 'acme.com',
      market: 'gb',
      keywords: ['scheduler', 'planner', 'calendar'],
      nextRunAt: new Date(),
      createdAt: new Date(),
      ...extra,
    });
  // loaded, switched on, and due
  const due = async (env: Env, org = 'org') => {
    await env.service.load(org, acme);
    // which was a week ago
    env.db.data.seoLookup.at(-1)!.createdAt = new Date('2026-12-08T11:00:00Z');
    await env.service.setWeekly(org, { weekly: true });
    env.db.data.seoWebsite.find((p) => p.organizationId === org)!.nextRunAt =
      new Date(DUE);
    env.provider.websiteNumbers.mockClear();
  };
  const website = (env: Env) => env.db.data.seoWebsite[0];
  const nextWeek = new Date('2026-12-22T12:00:00Z');

  it('is off until turned on, and needs a website and a running tracker', async () => {
    const env = setup();
    await expect(
      env.service.setWeekly('org', { weekly: true })
    ).rejects.toMatchObject(status(404));

    await env.service.load('org', acme);
    await expect(
      env.service.setWeekly('org', { weekly: true })
    ).rejects.toMatchObject(status(400));
    expect(website(env).nextRunAt).toBeNull();

    aiCheck(env, { pausedReason: 'credits' });
    await expect(
      env.service.setWeekly('org', { weekly: true })
    ).rejects.toMatchObject(status(400));

    rankTracking(env);
    expect(await env.service.setWeekly('org', { weekly: true })).toEqual({
      weekly: true,
    });
    // a week after the numbers it has, to the millisecond they were saved
    const [latest] = env.db.data.seoSiteSnapshot.slice(-1);
    const after = dayjs(latest.updatedAt).add(7, 'day').toDate();
    expect(website(env).nextRunAt).toEqual(after);
    expect((await env.service.get('org')).weekly).toEqual({
      on: true,
      available: true,
      nextRunAt: after.toISOString(),
      skipped: null,
      skippedAt: null,
    });
  });

  it('charges 4 credits once when due, and moves a week on', async () => {
    const env = setup();
    rankTracking(env);
    await due(env);
    const before = env.spent();

    await Promise.all([env.service.startDueRuns(), env.service.startDueRuns()]);
    await env.service.startDueRuns();

    expect(env.provider.websiteNumbers).toHaveBeenCalledTimes(1);
    expect(env.provider.websiteHistory).not.toHaveBeenCalled();
    expect(env.spent()).toBe(before + 4);
    expect(website(env).nextRunAt).toEqual(nextWeek);
    expect(env.db.data.seoLookup.slice(-1)[0]).toMatchObject({
      status: 'done',
      credits: 4,
      reportDue: true,
    });
    expect((await env.service.get('org')).points.slice(-1)[0].keywords).toBe(
      112
    );
  });

  it('gives a weekly update to one email, once', async () => {
    const env = setup();
    rankTracking(env);
    await due(env);
    // the loads the customer pressed themselves are not mailed
    expect(await env.service.claimForEmail('org')).toBeNull();

    await env.service.startDueRuns();

    expect(await env.service.claimForEmail('other')).toBeNull();
    expect(await env.service.claimForEmail('org')).toMatchObject({
      domain: 'acme.com',
      place: 'United Kingdom (English)',
      latest: { keywords: 112 },
    });
    expect(await env.service.claimForEmail('org')).toBeNull();
  });

  it('mails no update older than a week', async () => {
    const env = setup();
    rankTracking(env);
    await due(env);
    await env.service.startDueRuns();

    jest.setSystemTime(new Date('2026-12-23T12:00:00Z'));

    expect(await env.service.claimForEmail('org')).toBeNull();
  });

  it('spends nothing once switched off', async () => {
    const env = setup();
    aiCheck(env);
    await due(env);
    const before = env.spent();

    await env.service.setWeekly('org', { weekly: false });
    await env.service.startDueRuns();

    expect(env.provider.websiteNumbers).not.toHaveBeenCalled();
    expect(env.spent()).toBe(before);
    expect(website(env).nextRunAt).toBeNull();
  });

  it.each([
    ['both are paused', { pausedReason: 'credits' }],
    ['both are stopped', { deletedAt: new Date() }],
  ])('waits, without spending, while %s', async (_, state) => {
    const env = setup();
    aiCheck(env);
    rankTracking(env);
    await due(env);
    Object.assign(env.db.data.seoTracker[0], state);
    Object.assign(env.db.data.seoRankTracker[0], state);

    await env.service.startDueRuns();

    expect(env.provider.websiteNumbers).not.toHaveBeenCalled();
    expect(website(env).nextRunAt).toEqual(new Date(DUE));
    expect((await env.service.get('org')).weekly).toMatchObject({
      on: true,
      available: false,
    });
  });

  it('leaves the next AI check and rank check their credits', async () => {
    const env = setup({ pro: false });
    aiCheck(env);
    rankTracking(env);
    await due(env);
    // the free 30: 4 spent, and the weeks of the two trackers are 4 and 3
    env.db.data.credits.push({
      id: 'used',
      organizationId: 'org',
      credits: 20,
      createdAt: new Date(),
    });

    await env.service.startDueRuns();

    expect(env.provider.websiteNumbers).not.toHaveBeenCalled();
    expect(env.spent()).toBe(24);
    expect(website(env)).toMatchObject({
      nextRunAt: nextWeek,
      skippedReason: 'credits',
    });
    expect((await env.service.get('org')).weekly.skipped).toBe('credits');
    expect(env.db.data.seoTracker[0].pausedReason).toBeNull();
    expect(env.db.data.seoRankTracker[0].pausedReason).toBeNull();
  });

  it('runs on the last credits that are spare, and forgets it skipped', async () => {
    const env = setup({ pro: false });
    aiCheck(env);
    rankTracking(env);
    await due(env);
    website(env).skippedReason = 'credits';
    env.db.data.credits.push({
      id: 'used',
      organizationId: 'org',
      credits: 15,
      createdAt: new Date(),
    });

    await env.service.startDueRuns();

    expect(env.spent()).toBe(23);
    expect(website(env).skippedReason).toBeNull();
  });

  it('reads the balance under the start lock, so a charge made meanwhile counts', async () => {
    const env = setup({ pro: false });
    aiCheck(env);
    rankTracking(env);
    await due(env);
    const locked = env.seo.withStartLock.bind(env.seo);
    jest
      .spyOn(env.seo, 'withStartLock')
      .mockImplementationOnce((org, busy, work) => {
        // something else was charged while this one was on its way to the lock
        env.db.data.credits.push({
          id: 'meanwhile',
          organizationId: org,
          credits: 20,
          createdAt: new Date(),
        });
        return locked(org, busy, work);
      });

    await env.service.startDueRuns();

    expect(env.provider.websiteNumbers).not.toHaveBeenCalled();
    expect(env.spent()).toBe(24);
    expect(website(env)).toMatchObject({
      nextRunAt: nextWeek,
      skippedReason: 'credits',
    });
  });

  it('updates only the workspaces on a list', async () => {
    const env = setup();
    aiCheck(env);
    aiCheck(env, {}, 'other');
    await due(env);
    await due(env, 'other');
    const before = env.spent('other');
    process.env.POST0_SEO_ORGS = 'org';

    await env.service.startDueRuns();
    delete process.env.POST0_SEO_ORGS;

    expect(env.provider.websiteNumbers).toHaveBeenCalledTimes(1);
    expect(env.spent('other')).toBe(before);
    expect(
      env.db.data.seoWebsite.find((p) => p.organizationId === 'other')
    ).toMatchObject({ nextRunAt: new Date(DUE) });
  });

  it('spends nothing when both checks stopped after the sweep listed it', async () => {
    const env = setup();
    aiCheck(env);
    await due(env);
    const listed = await env.repository.getDueWebsites(5);
    jest.spyOn(env.repository, 'getDueWebsites').mockResolvedValueOnce(listed);
    env.db.data.seoTracker[0].deletedAt = new Date();
    const before = env.spent();

    await env.service.startDueRuns();

    expect(listed).toHaveLength(1);
    expect(env.provider.websiteNumbers).not.toHaveBeenCalled();
    expect(env.spent()).toBe(before);
    expect(website(env).nextRunAt).toEqual(new Date(DUE));
  });

  it('charges nothing for a week the provider could not answer, and waits for the next', async () => {
    const env = setup();
    aiCheck(env);
    await due(env);
    const before = env.spent();
    env.provider.websiteNumbers.mockRejectedValueOnce(
      new DataforseoError('down', 50000, 0.012)
    );

    await env.service.startDueRuns();
    await env.service.startDueRuns();

    expect(env.provider.websiteNumbers).toHaveBeenCalledTimes(1);
    expect(env.spent()).toBe(before);
    expect(website(env).nextRunAt).toEqual(nextWeek);
  });

  const lastUpdate = async (env: Env) => {
    const { skipped, skippedAt } = (await env.service.get('org')).weekly;
    return { skipped, skippedAt };
  };
  const failedUpdate = async (env: Env, answer = 'down') => {
    env.provider.websiteNumbers.mockImplementationOnce(async () => {
      if (answer === 'down') {
        throw new DataforseoError(answer, 50000, 0.012);
      }
      return { months: [], cost: 0.012 };
    });
    await env.service.startDueRuns();
  };

  it.each([
    ['down', 'failed'],
    ['nothing', 'no_numbers'],
  ])(
    'keeps what happened to an update when the provider is %s, until a good one',
    async (answer, skipped) => {
      const env = setup();
      aiCheck(env);
      await due(env);

      await failedUpdate(env, answer);

      expect(await lastUpdate(env)).toEqual({
        skipped,
        skippedAt: '2026-12-15T12:00:00.000Z',
      });

      jest.setSystemTime(new Date('2026-12-22T12:00:00Z'));
      await env.service.startDueRuns();
      expect(await lastUpdate(env)).toEqual({ skipped: null, skippedAt: null });
    }
  );

  it.each([
    ['loads the numbers', (env: Env) => env.service.load('org', acme)],
    [
      'loads another website',
      (env: Env) => env.service.load('org', { ...acme, domain: 'other.com' }),
    ],
    [
      'turns the update off',
      (env: Env) => env.service.setWeekly('org', { weekly: false }),
    ],
  ])('forgets a failed update once the customer %s', async (_, press) => {
    const env = setup();
    aiCheck(env);
    await due(env);
    await failedUpdate(env);

    await press(env);

    expect(await lastUpdate(env)).toEqual({ skipped: null, skippedAt: null });
  });

  it.each([
    ['the same website', (env: Env) => env.service.load('org', acme)],
    [
      'another website',
      (env: Env) => env.service.load('org', { ...acme, domain: 'other.com' }),
    ],
    ['the past 12 months', (env: Env) => env.service.loadHistory('org', acme)],
  ])(
    'counts a load of %s the customer pressed as this week’s',
    async (_, press) => {
      const env = setup();
      aiCheck(env);
      await due(env);

      await press(env);

      expect(website(env).nextRunAt).toEqual(nextWeek);
      env.provider.websiteNumbers.mockClear();
      await env.service.startDueRuns();
      expect(env.provider.websiteNumbers).not.toHaveBeenCalled();
    }
  );

  it('leaves the date alone for a load that fails', async () => {
    const env = setup();
    aiCheck(env);
    await due(env);
    env.provider.websiteNumbers.mockRejectedValueOnce(
      new DataforseoError('down', 50000, 0.012)
    );

    await expect(env.service.load('org', acme)).rejects.toMatchObject(
      status(422)
    );

    expect(website(env).nextRunAt).toEqual(new Date(DUE));
  });

  it('tries again in an hour when it could not start', async () => {
    const env = setup();
    aiCheck(env);
    await due(env);
    // the day's limit of loads is used up
    mockStore.set('seoWebsite:org:2026-12-15', 30);

    await env.service.startDueRuns();

    expect(env.provider.websiteNumbers).not.toHaveBeenCalled();
    expect(website(env).nextRunAt).toEqual(new Date('2026-12-15T13:00:00Z'));
  });

  it('updates each workspace from its own credits, and none that was closed', async () => {
    const env = setup();
    aiCheck(env);
    aiCheck(env, {}, 'other');
    await due(env);
    await due(env, 'other');
    env.db.data.organizations[1].deletedAt = new Date() as never;

    await env.service.startDueRuns();

    expect(env.provider.websiteNumbers).toHaveBeenCalledTimes(1);
    expect(env.spent('org')).toBe(8);
    expect(env.spent('other')).toBe(4);
  });

  it('runs the next workspace when the update of one cannot', async () => {
    const env = setup();
    aiCheck(env);
    aiCheck(env, {}, 'other');
    await due(env);
    await due(env, 'other');
    const charge = env.subscription.chargeCredits.getMockImplementation()!;
    env.subscription.chargeCredits.mockImplementation(
      async (id, org, type, credits) => {
        if (org === 'org') {
          throw new Error('the ledger is down');
        }
        return charge(id, org, type, credits);
      }
    );

    await env.service.startDueRuns();

    expect(env.provider.websiteNumbers).toHaveBeenCalledTimes(1);
    expect(env.spent('org')).toBe(4);
    expect(env.spent('other')).toBe(8);
  });

  it('does nothing with SEO off', async () => {
    const env = setup();
    aiCheck(env);
    await due(env);
    process.env.POST0_SEO_ENABLED = 'false';

    await env.service.startDueRuns();

    expect(env.provider.websiteNumbers).not.toHaveBeenCalled();
  });
});

describe('what the routes take', () => {
  const errors = (type: new () => object, body: object) =>
    validateSync(plainToInstance(type, body)).map((p) => p.property);

  it('reads a website the way a rank check does', () => {
    const body = { domain: ' https://WWW.Acme.com/blog?x=1 ', market: 'gb' };

    expect(plainToInstance(LoadSeoWebsiteDto, body).domain).toBe('acme.com');
    expect(errors(LoadSeoWebsiteDto, body)).toEqual([]);
  });

  it.each([
    [{ domain: 'localhost', market: 'gb' }, ['domain']],
    [{ domain: '127.0.0.1', market: 'gb' }, ['domain']],
    [{ domain: 'acme.com', market: 'mars' }, ['market']],
    [{}, ['domain', 'market']],
  ])('refuses %o', (body, wrong) => {
    expect(errors(LoadSeoWebsiteDto, body)).toEqual(wrong);
  });

  it('takes the weekly switch as a yes or no only', () => {
    expect(errors(UpdateSeoWebsiteDto, { weekly: false })).toEqual([]);
    expect(errors(UpdateSeoWebsiteDto, { weekly: 'yes' })).toEqual(['weekly']);
  });
});
