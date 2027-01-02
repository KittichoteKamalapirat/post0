/**
 * @jest-environment ./jest/new-york.environment.js
 */
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AhrefsError } from '@post0/nestjs-libraries/ahrefs/ahrefs.service';
import { SeoStrengthDto } from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { SeoRepository } from './seo.repository';
import { SeoService } from './seo.service';
import { SeoStrengthRepository } from './seo.strength.repository';
import { SeoStrengthService } from './seo.strength.service';
import { seoMemory } from './seo.website.memory';

const mockStore = new Map<string, unknown>();
// when a key set with 'EX' is gone
const mockExpiry = new Map<string, number>();
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    set: async (key: string, value: unknown, ...options: unknown[]) => {
      if (options.includes('NX') && mockStore.has(key)) {
        return null;
      }
      mockStore.set(key, value);
      const ex = options.indexOf('EX');
      if (ex >= 0) {
        mockExpiry.set(key, Date.now() + (options[ex + 1] as number) * 1000);
      }
      return 'OK';
    },
    get: async (key: string) =>
      (mockExpiry.get(key) ?? Infinity) > Date.now()
        ? mockStore.get(key) ?? null
        : null,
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

const NOW = '2027-01-02T10:00:00Z';

const setup = ({ key = true } = {}) => {
  const db = seoMemory();
  db.workspace('ours');
  db.workspace('theirs');
  const model = { model: db.models } as never;
  const seoRepository = new SeoRepository(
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
  const repository = new SeoStrengthRepository(
    model,
    model,
    db.transaction as never
  );
  // credits have nothing to do with it, so there is nothing to charge with
  const seo = new SeoService(
    seoRepository,
    {} as never,
    {} as never,
    {} as never,
    {} as never
  );
  // what the provider says, a domain left out has no number
  const provider = {
    says: {} as Record<string, number | undefined>,
    enabled: () => key,
    domainRatings: jest.fn(
      async (domains: string[]) =>
        new Map(
          domains.flatMap((domain): [string, number][] =>
            provider.says[domain] === undefined
              ? []
              : [[domain, provider.says[domain]!]]
          )
        )
    ),
  };
  const service = new SeoStrengthService(
    repository,
    seoRepository,
    seo,
    provider as never
  );

  // a website watched since before, without asking anything
  const watching = (org: string, ...domains: string[]) =>
    domains.forEach((domain) =>
      db.data.seoStrengthSite.push({
        organizationId: org,
        domain,
        checkedAt: null,
        createdAt: new Date(),
      })
    );
  const reading = (
    org: string,
    domain: string,
    day: string,
    rating: number
  ) =>
    db.data.seoStrengthReading.push({
      organizationId: org,
      domain,
      day: new Date(`${day}T00:00:00Z`),
      rating,
      readAt: new Date(`${day}T06:00:00Z`),
    });
  const sites = async (org = 'ours') => {
    const strength = await service.get(org);
    if (!strength.enabled) {
      throw new Error('Strength is off');
    }
    return strength.sites;
  };
  const site = async (domain: string, org = 'ours') =>
    (await sites(org)).find((p) => p.domain === domain)!;
  const readings = (org: string) =>
    db.data.seoStrengthReading
      .filter((p) => p.organizationId === org)
      .map((p) => [p.domain, p.day.toISOString().slice(0, 10), p.rating]);
  const asked = () => provider.domainRatings.mock.calls.map(([d]) => d);

  return {
    db,
    service,
    provider,
    repository,
    watching,
    reading,
    sites,
    site,
    readings,
    asked,
  };
};

const env = process.env;

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(NOW), doNotFake: ['nextTick'] });
  process.env = { ...env, POST0_SEO_ENABLED: 'true' };
  delete process.env.POST0_SEO_ORGS;
  mockStore.clear();
  mockExpiry.clear();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  process.env = env;
});

const tomorrow = () => jest.setSystemTime(new Date('2027-01-03T00:05:00Z'));
const later = (seconds: number) =>
  jest.setSystemTime(Date.now() + seconds * 1000);

describe('the domain a website is added with', () => {
  const read = (domain: string) => {
    const dto = plainToInstance(SeoStrengthDto, { domain });
    return { domain: dto.domain, valid: !validateSync(dto).length };
  };

  it.each(['https://www.One.example/pricing?a=1', ' one.example. '])(
    'is cleaned like any website of the SEO page: %s',
    (typed) => {
      expect(read(typed)).toEqual({ domain: 'one.example', valid: true });
    }
  );

  it.each(['', 'localhost', 'not a domain', 'http://127.0.0.1'])(
    'is refused: %s',
    (typed) => {
      expect(read(typed).valid).toBe(false);
    }
  );
});

describe('website strength', () => {
  it('is tested west of UTC, where a day read as local time shows', () => {
    expect(new Date(NOW).getTimezoneOffset()).toBe(300);
  });

  it('says it is off with no key, and stores and asks nothing', async () => {
    const { service, db, provider } = setup({ key: false });

    await expect(service.get('ours')).resolves.toEqual({ enabled: false });
    await expect(
      service.add('ours', { domain: 'one.example' })
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.remove('ours', { domain: 'one.example' })
    ).rejects.toMatchObject({ status: 404 });
    expect(db.data.seoStrengthSite).toEqual([]);
    expect(provider.domainRatings).not.toHaveBeenCalled();
  });

  it.each([
    ['SEO is off', { POST0_SEO_ENABLED: 'false' }],
    ['the workspace is not on the list', { POST0_SEO_ORGS: 'theirs' }],
  ])('is not found when %s', async (_, variables) => {
    const { service } = setup();
    Object.assign(process.env, variables);

    for (const call of [
      () => service.get('ours'),
      () => service.add('ours', { domain: 'one.example' }),
      () => service.remove('ours', { domain: 'one.example' }),
    ]) {
      await expect(call()).rejects.toMatchObject({ status: 404 });
    }
  });

  // the page tells an old reading from a new one by it, not by its own clock
  it('says which UTC day it is', async () => {
    const { service } = setup();

    await expect(service.get('ours')).resolves.toMatchObject({
      today: '2027-01-02',
    });
    // 19:05 on the 2nd in New York
    tomorrow();
    await expect(service.get('ours')).resolves.toMatchObject({
      today: '2027-01-03',
    });
  });

  it('reads a website as it is added, as the point of today', async () => {
    const { service, provider, asked, site } = setup();
    provider.says['one.example'] = 12.3;

    await expect(
      service.add('ours', { domain: 'one.example' })
    ).resolves.toEqual({ domain: 'one.example' });

    expect(asked()).toEqual([['one.example']]);
    expect(await site('one.example')).toEqual({
      domain: 'one.example',
      rating: 12.3,
      points: [{ day: '2027-01-02', rating: 12.3 }],
      change: null,
    });
  });

  it('keeps a website the provider could not be asked about, for the next sweep', async () => {
    const { service, provider, asked, site, readings } = setup();
    provider.domainRatings.mockRejectedValueOnce(
      new AhrefsError('Ahrefs answered 500', 500)
    );

    await service.add('ours', { domain: 'one.example' });
    expect(await site('one.example')).toMatchObject({
      rating: null,
      points: [],
    });

    provider.says['one.example'] = 5;
    later(3601);
    await service.startDueRuns();

    expect(asked()).toHaveLength(2);
    expect(readings('ours')).toEqual([['one.example', '2027-01-02', 5]]);
  });

  it('stores no number, and asks again only tomorrow, when the answer has none', async () => {
    const { service, provider, asked, readings } = setup();

    await service.add('ours', { domain: 'one.example' });
    await service.startDueRuns();

    expect(asked()).toHaveLength(1);
    expect(readings('ours')).toEqual([]);

    tomorrow();
    provider.says['one.example'] = 4;
    await service.startDueRuns();

    expect(readings('ours')).toEqual([['one.example', '2027-01-03', 4]]);
  });

  it('watches a website once however often it is added', async () => {
    const { service, provider, asked, sites } = setup();
    provider.says['one.example'] = 3;

    await service.add('ours', { domain: 'one.example' });
    await service.add('ours', { domain: 'one.example' });

    expect(await sites()).toHaveLength(1);
    expect(asked()).toHaveLength(1);
  });

  it('watches up to five websites', async () => {
    const { service, watching, sites } = setup();
    watching('ours', ...[1, 2, 3, 4, 5].map((n) => `w${n}.example`));

    await expect(
      service.add('ours', { domain: 'six.example' })
    ).rejects.toMatchObject({
      status: 409,
      message: 'You can watch up to 5 websites. Remove one first.',
    });
    // one already there is not a sixth
    await expect(
      service.add('ours', { domain: 'w1.example' })
    ).resolves.toBeDefined();
    // and another workspace has its own five
    await service.add('theirs', { domain: 'six.example' });

    await service.remove('ours', { domain: 'w1.example' });
    await service.add('ours', { domain: 'six.example' });

    expect((await sites()).map((p) => p.domain)).toEqual([
      'w2.example',
      'w3.example',
      'w4.example',
      'w5.example',
      'six.example',
    ]);
  });

  it('refuses a second add while one is being saved', async () => {
    const { service } = setup();
    mockStore.set('seoStrength:ours', '1');

    await expect(
      service.add('ours', { domain: 'one.example' })
    ).rejects.toMatchObject({ status: 429 });
  });

  it('stops reading at once after 20 adds in a day, the sweep still does', async () => {
    const { service, provider, asked, readings } = setup();
    provider.says['one.example'] = 2;
    for (let n = 0; n < 21; n++) {
      await service.add('ours', { domain: 'one.example' });
      await service.remove('ours', { domain: 'one.example' });
    }
    expect(asked()).toHaveLength(20);

    await service.add('ours', { domain: 'one.example' });
    await service.startDueRuns();

    expect(asked()).toHaveLength(21);
    expect(readings('ours')).toEqual([['one.example', '2027-01-02', 2]]);
  });

  it('forgets the history of a removed website, so it starts clean', async () => {
    const { service, watching, reading, site, readings } = setup();
    watching('ours', 'one.example', 'two.example');
    watching('theirs', 'one.example');
    reading('ours', 'one.example', '2026-12-30', 9);
    reading('ours', 'two.example', '2026-12-30', 8);
    reading('theirs', 'one.example', '2026-12-30', 9);

    await service.remove('ours', { domain: 'one.example' });

    expect(readings('ours')).toEqual([['two.example', '2026-12-30', 8]]);
    expect(readings('theirs')).toEqual([['one.example', '2026-12-30', 9]]);
    await service.add('ours', { domain: 'one.example' });
    expect((await site('one.example')).points).toEqual([]);
  });

  it('keeps each workspace to its own websites and history', async () => {
    const { service, watching, reading, sites, db } = setup();
    watching('theirs', 'secret.example');
    reading('theirs', 'secret.example', '2026-12-30', 44);

    expect(await sites('ours')).toEqual([]);
    await expect(
      service.remove('ours', { domain: 'secret.example' })
    ).rejects.toMatchObject({ status: 404 });
    // watching the same website shows none of what theirs read
    watching('ours', 'secret.example');
    expect((await sites('ours'))[0].points).toEqual([]);
    expect(db.data.seoStrengthSite).toHaveLength(2);
    expect(db.data.seoStrengthReading).toHaveLength(1);
    expect((await sites('theirs'))[0].points).toHaveLength(1);
  });

  describe('the change it tells', () => {
    const changeOf = async (...points: [string, number][]) => {
      const { watching, reading, site } = setup();
      watching('ours', 'one.example');
      points.forEach(([day, rating]) =>
        reading('ours', 'one.example', day, rating)
      );
      return (await site('one.example')).change;
    };

    it('is none with one reading', async () => {
      expect(await changeOf(['2027-01-02', 17])).toBeNull();
    });

    it('is since the first reading while there is less than 30 days of them', async () => {
      expect(
        await changeOf(
          ['2026-12-24', 17],
          ['2026-12-28', 25],
          ['2027-01-02', 19]
        )
      ).toEqual({ by: 2, days: 9 });
    });

    it('is since the newest reading at least 30 days back', async () => {
      expect(
        await changeOf(
          ['2026-10-01', 1],
          ['2026-12-03', 15],
          ['2026-12-05', 16],
          ['2027-01-02', 12]
        )
      ).toEqual({ by: -3, days: 30 });
    });

    it('is zero when nothing moved, and free of rounding noise', async () => {
      expect(
        await changeOf(['2027-01-01', 12.1], ['2027-01-02', 12.1])
      ).toEqual({ by: 0, days: 1 });
      expect(
        await changeOf(['2027-01-01', 12.1], ['2027-01-02', 12.4])
      ).toEqual({ by: 0.3, days: 1 });
    });
  });

  it('gives the last year of history', async () => {
    const { watching, reading, site } = setup();
    watching('ours', 'one.example');
    reading('ours', 'one.example', '2025-06-01', 1);
    reading('ours', 'one.example', '2026-01-02', 2);
    reading('ours', 'one.example', '2027-01-02', 3);

    expect((await site('one.example')).points.map((p) => p.rating)).toEqual([
      2, 3,
    ]);
  });

  describe('the website it suggests first', () => {
    const follows = (db: ReturnType<typeof setup>['db'], org: string) =>
      db.data.seoWebsite.push({
        organizationId: org,
        domain: `${org}.example`,
        market: 'us',
      });
    const suggested = async (test: ReturnType<typeof setup>) => {
      const strength = await test.service.get('ours');
      return strength.enabled ? strength.suggested : undefined;
    };

    it('is the one the workspace follows on Google, while it watches nothing', async () => {
      const test = setup();
      follows(test.db, 'theirs');
      expect(await suggested(test)).toBeNull();

      follows(test.db, 'ours');
      expect(await suggested(test)).toBe('ours.example');
      // only reading it adds nothing
      expect(test.db.data.seoStrengthSite).toEqual([]);

      test.watching('ours', 'one.example');
      expect(await suggested(test)).toBeNull();
    });
  });

  describe('the daily refresh', () => {
    it.each([
      ['there is no key', { key: false }, {}],
      ['SEO is off', {}, { POST0_SEO_ENABLED: 'false' }],
      ['the list holds nobody', {}, { POST0_SEO_ORGS: '' }],
    ])('asks nothing when %s', async (_, options, variables) => {
      const { service, watching, provider } = setup(options);
      watching('ours', 'one.example');
      Object.assign(process.env, variables);

      await service.startDueRuns();

      expect(provider.domainRatings).not.toHaveBeenCalled();
    });

    it('reads only the workspaces on a list', async () => {
      const { service, watching, asked } = setup();
      watching('ours', 'one.example');
      watching('theirs', 'two.example');
      process.env.POST0_SEO_ORGS = 'theirs';

      await service.startDueRuns();

      expect(asked()).toEqual([['two.example']]);
    });

    it('asks once about a website several workspaces watch, and gives each its point', async () => {
      const { service, watching, provider, asked, readings } = setup();
      watching('ours', 'one.example', 'two.example');
      watching('theirs', 'one.example');
      provider.says = { 'one.example': 31, 'two.example': 7 };

      await service.startDueRuns();

      expect(asked()).toEqual([['one.example', 'two.example']]);
      expect(readings('ours')).toEqual([
        ['one.example', '2027-01-02', 31],
        ['two.example', '2027-01-02', 7],
      ]);
      expect(readings('theirs')).toEqual([['one.example', '2027-01-02', 31]]);
    });

    it('asks once a UTC day', async () => {
      const { service, watching, provider, asked, readings } = setup();
      watching('ours', 'one.example');
      provider.says['one.example'] = 3;

      await service.startDueRuns();
      jest.setSystemTime(new Date('2027-01-02T23:59:00Z'));
      await service.startDueRuns();
      expect(asked()).toHaveLength(1);

      tomorrow();
      provider.says['one.example'] = 4;
      await service.startDueRuns();

      expect(readings('ours')).toEqual([
        ['one.example', '2027-01-02', 3],
        ['one.example', '2027-01-03', 4],
      ]);
    });

    it('keeps one point for a day that is read twice', async () => {
      const { repository, watching, readings } = setup();
      watching('ours', 'one.example');

      await repository.saveReading('ours', 'one.example', 3, new Date(NOW));
      await repository.saveReading(
        'ours',
        'one.example',
        4,
        new Date('2027-01-02T18:00:00Z')
      );

      expect(readings('ours')).toEqual([['one.example', '2027-01-02', 4]]);
    });

    it('saves nothing for a website removed while it was being asked about', async () => {
      const { service, watching, provider, readings } = setup();
      watching('ours', 'one.example');
      provider.domainRatings.mockImplementationOnce(async () => {
        await service.remove('ours', { domain: 'one.example' });
        return new Map([['one.example', 3]]);
      });

      await service.startDueRuns();

      expect(readings('ours')).toEqual([]);
    });

    it('leaves a deleted workspace alone', async () => {
      const { service, watching, db, provider } = setup();
      watching('ours', 'one.example');
      db.data.organizations[0].deletedAt = new Date();

      await service.startDueRuns();

      expect(provider.domainRatings).not.toHaveBeenCalled();
    });

    const many = (count: number) =>
      Array.from({ length: count }, (_, n) => `w${n}.example`);

    it('asks about one batch of 1000 websites a cycle, the rest waits for the next', async () => {
      const { service, watching, asked } = setup();
      watching('ours', ...many(1500));
      // the same ones again add no website to ask about
      watching('theirs', ...many(1500));

      await service.startDueRuns();

      expect(asked().map((p) => p.length)).toEqual([1000]);

      await service.startDueRuns();

      expect(asked().map((p) => p.length)).toEqual([1000, 1000]);
    });

    it.each([0, 200])(
      'asks again next cycle what a call that failed with %s asked about',
      async (status) => {
        const { service, watching, provider, asked, readings } = setup();
        watching('ours', 'one.example');
        provider.says['one.example'] = 6;
        provider.domainRatings.mockRejectedValueOnce(
          new AhrefsError('no', status)
        );

        await expect(service.startDueRuns()).resolves.toBeUndefined();
        await service.startDueRuns();

        expect(asked()).toEqual([['one.example'], ['one.example']]);
        expect(readings('ours')).toEqual([['one.example', '2027-01-02', 6]]);
      }
    );

    it('never throws into the sweep it is part of', async () => {
      const { service, repository } = setup();
      jest
        .spyOn(repository, 'getDueSites')
        .mockRejectedValueOnce(new Error('database'));

      await expect(service.startDueRuns()).resolves.toBeUndefined();
    });
  });

  describe('after a call that would only fail again', () => {
    const failsOnce = (
      provider: ReturnType<typeof setup>['provider'],
      status: number,
      retryAfter?: number
    ) =>
      provider.domainRatings.mockRejectedValueOnce(
        new AhrefsError('no', status, retryAfter)
      );
    // the calls made once so long has gone by since the failure
    const callsAfter = async (
      test: ReturnType<typeof setup>,
      seconds: number
    ) => {
      jest.setSystemTime(new Date(NOW).getTime() + seconds * 1000);
      await test.service.startDueRuns();
      return test.asked().length;
    };
    const failed = async (status: number, retryAfter?: number) => {
      const test = setup();
      test.watching('ours', 'one.example');
      failsOnce(test.provider, status, retryAfter);
      await test.service.startDueRuns();
      return test;
    };

    it.each([401, 403, 429, 500, 503])(
      'asks nothing for an hour after a %s',
      async (status) => {
        const test = await failed(status);

        expect(await callsAfter(test, 59 * 60)).toBe(1);
        expect(await callsAfter(test, 61 * 60)).toBe(2);
      }
    );

    it.each([
      ['longer than an hour', 7200, 7200],
      ['shorter than an hour', 60, 60],
      ['more than a day, which is cut to a day', 10 * 86400, 86400],
    ])(
      'waits as long as a 429 says when that is %s',
      async (_, retryAfter, waits) => {
        const test = await failed(429, retryAfter);

        expect(await callsAfter(test, waits - 1)).toBe(1);
        // a day later the website is due again either way
        expect(await callsAfter(test, waits + 1)).toBe(2);
      }
    );

    it('does not read a website as it is added, the sweep does later', async () => {
      const { service, provider, asked, readings } = await failed(401);
      provider.says = { 'one.example': 1, 'two.example': 2 };

      await expect(
        service.add('ours', { domain: 'two.example' })
      ).resolves.toEqual({ domain: 'two.example' });
      expect(asked()).toHaveLength(1);

      later(3601);
      await service.startDueRuns();
      expect(readings('ours')).toHaveLength(2);
    });

    it('also waits when the failure came from adding a website', async () => {
      const { service, provider, asked } = setup();
      failsOnce(provider, 403);

      await service.add('ours', { domain: 'one.example' });
      await service.startDueRuns();

      expect(asked()).toHaveLength(1);
    });
  });

  describe('a website Ahrefs will not take', () => {
    const names = (count: number) =>
      Array.from({ length: count }, (_, n) => `w${n}.example`);
    // a call with one of these in it is refused as a whole
    const refuses = (
      provider: ReturnType<typeof setup>['provider'],
      bad: (domain: string) => boolean,
      status = 400
    ) =>
      provider.domainRatings.mockImplementation(async (domains: string[]) => {
        if (domains.some(bad)) {
          throw new AhrefsError('no', status);
        }
        return new Map(domains.map((domain) => [domain, 5]));
      });

    it.each([400, 422])(
      'leaves only that one without a number until tomorrow, on a %s',
      async (status) => {
        const { service, watching, provider, readings, asked } = setup();
        watching('ours', 'one.example', 'two.example', 'foo.internal');
        watching('theirs', 'three.example', 'foo.internal');
        refuses(provider, (d) => d === 'foo.internal', status);

        await service.startDueRuns();

        expect(readings('ours')).toEqual([
          ['one.example', '2027-01-02', 5],
          ['two.example', '2027-01-02', 5],
        ]);
        expect(readings('theirs')).toEqual([
          ['three.example', '2027-01-02', 5],
        ]);

        const calls = asked().length;
        await service.startDueRuns();
        expect(asked()).toHaveLength(calls);

        tomorrow();
        await service.startDueRuns();
        expect(asked().slice(calls).flat()).toContain('foo.internal');
      }
    );

    // the last of the batch is the one that takes the most calls to reach
    it('is found in a full batch in one cycle, and all the others get theirs', async () => {
      const { service, watching, provider, db, asked } = setup();
      watching('ours', ...names(1000));
      refuses(provider, (d) => d === 'w999.example');

      await service.startDueRuns();

      expect(asked().length).toBeLessThanOrEqual(24);
      expect(db.data.seoStrengthReading).toHaveLength(999);
      const calls = asked().length;
      await service.startDueRuns();
      expect(asked()).toHaveLength(calls);
    });

    it('does not stop a cycle getting somewhere, however many there are', async () => {
      const { service, watching, provider, db, asked } = setup();
      watching('ours', ...names(1000));
      refuses(provider, () => true);
      const settled = () =>
        db.data.seoStrengthSite.filter((p) => p.checkedAt).length;

      await service.startDueRuns();
      const first = settled();
      expect(first).toBeGreaterThan(0);
      expect(asked()).toHaveLength(24);

      await service.startDueRuns();
      expect(settled()).toBeGreaterThan(first);
      expect(asked()).toHaveLength(48);
    });

    it('is given no more calls once 30 seconds have gone by', async () => {
      const { service, watching, provider, asked } = setup();
      watching('ours', ...names(1000));
      provider.domainRatings.mockImplementation(async () => {
        jest.setSystemTime(Date.now() + 14 * 1000);
        throw new AhrefsError('no', 400);
      });

      await service.startDueRuns();

      // at 0, 14 and 28 seconds
      expect(asked()).toHaveLength(3);
    });

    it.each([0, 200, 401, 429, 500])(
      'is not looked for when the call failed with %s',
      async (status) => {
        const { service, watching, provider, asked } = setup();
        watching('ours', 'one.example', 'two.example');
        refuses(provider, () => true, status);

        await service.startDueRuns();

        expect(asked()).toHaveLength(1);
      }
    );

    it('is watched with no number when it is refused as it is added', async () => {
      const { service, provider, asked, site } = setup();
      refuses(provider, (d) => d === 'foo.internal', 422);

      await expect(
        service.add('ours', { domain: 'foo.internal' })
      ).resolves.toEqual({ domain: 'foo.internal' });
      await service.startDueRuns();

      expect(await site('foo.internal')).toMatchObject({
        rating: null,
        points: [],
      });
      expect(asked()).toHaveLength(1);
    });
  });
});
