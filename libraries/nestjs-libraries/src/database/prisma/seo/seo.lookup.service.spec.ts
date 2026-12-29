import dayjs from 'dayjs';
import { omit } from 'lodash';
import {
  DataforseoError,
  SerpResult,
} from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import {
  CheckSeoRanksDto,
  SearchSeoKeywordsDto,
  SeoKeyword,
  StartSeoCheckDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { SeoLookupService } from './seo.lookup.service';
import { SeoService } from './seo.service';

const mockCounts = new Map<string, number>();
const mockLocks = new Set<string>();
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    incr: async (key: string) => {
      mockCounts.set(key, (mockCounts.get(key) || 0) + 1);
      return mockCounts.get(key);
    },
    expire: async () => 1,
    set: async (key: string) => {
      if (mockLocks.has(key)) {
        return null;
      }
      mockLocks.add(key);
      return 'OK';
    },
    del: async (key: string) => mockLocks.delete(key),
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

const search: SearchSeoKeywordsDto = { keyword: 'scheduler', market: 'us' };
const ranks: CheckSeoRanksDto = {
  domain: 'acme.com',
  keywords: ['post scheduler', 'social calendar', 'auto poster'],
  market: 'gb',
};

const keyword = (text: string, volume: number): SeoKeyword => ({
  keyword: text,
  volume,
  difficulty: 20,
  intent: 'commercial',
  cpc: 1.5,
});

const at = (position: number, domain: string): SerpResult => ({
  position,
  domain,
  title: `${domain} at ${position}`,
  url: `https://${domain}/`,
});

const status = (code: number) => ({ status: code });

const unreadable = (position: number): SerpResult => ({
  position,
  domain: null,
  title: `Unreadable ${position}`,
  url: null,
});

const check: StartSeoCheckDto = {
  brand: 'Acme',
  domain: 'acme.com',
  questions: ['Which tool schedules posts?', 'Which one is cheapest?'],
  engines: ['chatgpt', 'gemini'],
};

const setup = ({ pro = true, configured = true } = {}) => {
  // bought credits still unspent, as the ledger counts them
  let bought = 0;
  const lookups: any[] = [];
  const checkRows: any[] = [];
  const answers: any[] = [];
  let charges: { id: string; org: string; at: Date; credits: number }[] = [];

  const keywordIdeas = jest.fn(async (_seed: string, _market: string) => ({
    keywords: [keyword('scheduler', 900), keyword('free scheduler', 300)],
    cost: 0.036,
  }));
  const googleResults = jest.fn(async (_keyword: string, _market: string) => ({
    results: [at(1, 'other.com'), at(2, 'acme.com')],
    cost: 0.008,
  }));
  const charge = jest.fn(
    async (id: string, org: string, _type: string, credits: number) => {
      charges.push({ id, org, at: new Date(), credits });
    }
  );
  const provider = {
    enabled: () => configured,
    keywordIdeas,
    googleResults,
    submitAiAnswer: async (_: string, __: string, tag: string) => ({
      taskId: tag,
      cost: 0.002,
    }),
    readAiAnswer: async () => ({ state: 'pending' }),
  };
  // a charge becomes what was delivered, the same for a lookup and a check
  const settle = (id: string, credits: number) => {
    charges = charges.flatMap((c) =>
      c.id !== id ? [c] : credits ? [{ ...c, credits }] : []
    );
  };
  const subscription = {
    usedCredits: async (org: string, from: dayjs.Dayjs) =>
      charges
        .filter((c) => c.org === org && !dayjs(c.at).isBefore(from))
        .reduce((sum, c) => sum + c.credits, 0),
    chargeCredits: charge,
    extraCredits: async () => ({ extra: bought, covered: 0 }),
  };
  const repository = {
    createLookup: async (organizationId: string, data: any) => {
      const lookup = {
        id: `lookup-${lookups.length + 1}`,
        organizationId,
        status: 'running',
        cost: 0,
        result: null,
        error: null,
        delivered: 0,
        ranked: 0,
        createdAt: new Date(),
        ...data,
      };
      lookups.push(lookup);
      return { id: lookup.id };
    },
    // taken by whoever gets there first
    createRunLookup: async (
      org: string,
      { trackerId }: { trackerId: string },
      data: any
    ) =>
      lookups.some((p) => p.trackerId === trackerId)
        ? undefined
        : repository.createLookup(org, {
            ...data,
            trackerId,
            reportDue: true,
          }),
    getLookups: async (org: string, kind: string) =>
      lookups
        .filter((p) => p.organizationId === org && p.kind === kind)
        .reverse()
        .map((p) => omit(p, 'organizationId', 'cost', 'error', 'result')),
    getLookup: async (org: string, id: string) => {
      const found = lookups.find(
        (p) => p.id === id && p.organizationId === org
      );
      return found ? omit(found, 'organizationId', 'cost') : null;
    },
    getTracker: async (): Promise<null> => null,
    getRunningLookups: async (org: string) =>
      lookups
        .filter((p) => p.organizationId === org && p.status === 'running')
        .map(({ id, kind, createdAt }) => ({ id, kind, createdAt })),
    endLookup: jest.fn(async (org: string, id: string, data: any) => {
      const lookup = lookups.find(
        (p) => p.id === id && p.organizationId === org && p.status === 'running'
      );
      if (!lookup) {
        return;
      }
      Object.assign(lookup, data);
      settle(id, data.credits);
    }),
    createCheck: async (organizationId: string, data: any, rows: any[]) => {
      const id = `check-${checkRows.length + 1}`;
      checkRows.push({
        id,
        organizationId,
        status: 'running',
        createdAt: new Date(),
        ...data,
      });
      const created = rows.map((row, index) => ({
        id: `${id}-answer-${index}`,
        checkId: id,
        status: 'pending',
        taskId: null,
        createdAt: new Date(),
        ...row,
      }));
      answers.push(...created);
      return { id, answers: created };
    },
    getChecks: async (org: string) =>
      checkRows
        .filter((c) => c.organizationId === org)
        .map((c) => ({
          ...c,
          answers: answers.filter((a) => a.checkId === c.id),
        })),
    getRunningChecks: async (org: string) =>
      checkRows.filter(
        (c) => c.organizationId === org && c.status === 'running'
      ),
    getPendingAnswers: async (_: string, checkId: string) =>
      answers.filter((a) => a.checkId === checkId && a.status === 'pending'),
    getAnswerStatuses: async (_: string, checkId: string) =>
      answers.filter((a) => a.checkId === checkId),
    updatePendingAnswer: async (_: string, id: string, data: any) => {
      const answer = answers.find((a) => a.id === id && a.status === 'pending');
      if (answer) {
        Object.assign(answer, data);
      }
    },
    endCheck: async (_: string, id: string, data: any) => {
      const found = checkRows.find(
        (c) => c.id === id && c.status === 'running'
      );
      if (found) {
        Object.assign(found, data);
        settle(id, data.credits);
      }
    },
  };

  const checks = new SeoService(
    repository as never,
    provider as never,
    subscription as never,
    {
      enabled: () => true,
      hasActivePro: async () => pro,
    } as never,
    {} as never
  );
  const service = new SeoLookupService(
    repository as never,
    checks,
    provider as never,
    subscription as never
  );

  const left = async (org = 'org') => (await checks.credits(org)).left;
  const spend = (credits: number) =>
    charges.push({
      id: `spent-${charges.length}`,
      org: 'org',
      at: new Date(),
      credits,
    });
  const open = (id: string) => service.getLookup('org', id);

  const age = (rows: { createdAt: Date }[], minutes: number) =>
    rows.forEach((row) => {
      row.createdAt = dayjs().subtract(minutes, 'minute').toDate();
    });

  return {
    service,
    checks,
    lookups,
    checkRows,
    answers,
    age,
    charge,
    save: repository.endLookup,
    keywordIdeas,
    googleResults,
    left,
    spend,
    buy: (credits: number) => {
      bought = credits;
    },
    open,
  };
};

// a provider call that answers when the test says so
const held = () => {
  let release!: (value: any) => void;
  const promise = new Promise<any>((resolve) => (release = resolve));
  return { promise, release };
};

const settled = () => new Promise((resolve) => setImmediate(resolve));

describe('SeoLookupService', () => {
  beforeEach(() => {
    mockCounts.clear();
    mockLocks.clear();
    process.env.POST0_SEO_ENABLED = 'true';
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });
  afterAll(() => {
    delete process.env.POST0_SEO_ENABLED;
  });

  it('does not exist while the switch is off', async () => {
    const { service, charge, keywordIdeas, googleResults } = setup();
    delete process.env.POST0_SEO_ENABLED;

    for (const call of [
      () => service.getLookups('org', 'keywords'),
      () => service.getLookup('org', 'lookup-1'),
      () => service.searchKeywords('org', search),
      () => service.checkRanks('org', ranks),
    ]) {
      await expect(call()).rejects.toMatchObject(status(404));
    }
    expect(charge).not.toHaveBeenCalled();
    expect(keywordIdeas).not.toHaveBeenCalled();
    expect(googleResults).not.toHaveBeenCalled();
  });

  it('lists but cannot start without a provider', async () => {
    const { service, charge, lookups } = setup({ configured: false });

    await expect(service.searchKeywords('org', search)).rejects.toMatchObject(
      status(503)
    );
    await expect(service.checkRanks('org', ranks)).rejects.toMatchObject(
      status(503)
    );
    expect(await service.getLookups('org', 'ranks')).toMatchObject({
      credits: { left: 300 },
      prices: { keywords: 5, ranks: 1 },
      lookups: [],
    });
    expect(charge).not.toHaveBeenCalled();
    expect(lookups).toEqual([]);
  });

  describe('bought credits', () => {
    it('run a lookup the allowance cannot pay for', async () => {
      const { service, charge, buy, spend, open } = setup();
      spend(300);
      await expect(
        service.searchKeywords('org', search)
      ).rejects.toMatchObject({ status: 409, message: 'Not enough credits' });

      buy(5);
      const { id } = (await service.searchKeywords('org', search))!;

      expect(charge).toHaveBeenCalledWith(
        expect.any(String),
        'org',
        'seo_credits',
        5,
        0
      );
      expect(await open(id)).toMatchObject({ status: 'done' });
    });
  });

  describe('keyword ideas', () => {
    it('charges five credits, then asks, and keeps what came back', async () => {
      const { service, charge, keywordIdeas, left, open } = setup();
      keywordIdeas.mockImplementation(async () => {
        expect(charge).toHaveBeenCalledWith(
          'lookup-1',
          'org',
          'seo_credits',
          5
        );
        return { keywords: [keyword('scheduler', 900)], cost: 0.036 };
      });

      const { id } = await service.searchKeywords('org', search);

      expect(keywordIdeas).toHaveBeenCalledWith('scheduler', 'us');
      expect(await open(id)).toMatchObject({
        kind: 'keywords',
        status: 'done',
        credits: 5,
        error: null,
        input: { keyword: 'scheduler', market: 'us' },
        result: [keyword('scheduler', 900)],
      });
      expect(await left()).toBe(295);
      expect((await service.getLookups('org', 'keywords')).lookups).toEqual([
        expect.objectContaining({ id, delivered: 1, ranked: 0 }),
      ]);
    });

    it('costs nothing when no keyword came back', async () => {
      const { service, keywordIdeas, left, open, lookups } = setup();
      keywordIdeas.mockResolvedValue({ keywords: [], cost: 0.024 });

      const { id } = await service.searchKeywords('org', search);

      expect(await open(id)).toMatchObject({
        status: 'failed',
        credits: 0,
        result: null,
        error: expect.stringContaining('found no keywords'),
      });
      expect(await left()).toBe(300);
      expect(lookups[0].cost).toBe(0.024);
    });

    it('costs nothing when the provider fails, and records what it billed', async () => {
      const { service, keywordIdeas, left, open, lookups } = setup();
      keywordIdeas.mockRejectedValue(
        new DataforseoError('broke', 50000, 0.012)
      );

      const { id } = await service.searchKeywords('org', search);

      expect(await open(id)).toMatchObject({ status: 'failed', credits: 0 });
      expect(await left()).toBe(300);
      expect(lookups[0].cost).toBe(0.012);
    });
  });

  describe('rank check', () => {
    it('says where the site is for each keyword and charges only those checked', async () => {
      const { service, googleResults, left, open, lookups } = setup();
      googleResults.mockImplementation(async (text: string) => {
        if (text === 'auto poster') {
          throw new DataforseoError('timeout', 0, 0);
        }
        return {
          results:
            text === 'post scheduler'
              ? // out of order, and twice on the page
                [
                  at(9, 'acme.com'),
                  at(3, 'c.com'),
                  at(1, 'a.com'),
                  at(4, 'blog.acme.com'),
                  at(2, 'b.com'),
                ]
              : [at(1, 'notacme.com'), at(2, 'acme.com.evil.io')],
          cost: 0.008,
        };
      });

      const { id } = await service.checkRanks('org', ranks);

      const top = ['a.com', 'b.com', 'c.com'].map((domain, index) => ({
        domain,
        title: `${domain} at ${index + 1}`,
      }));
      expect((await open(id)).result).toEqual([
        {
          keyword: 'post scheduler',
          status: 'ranked',
          position: 4,
          url: 'https://blog.acme.com/',
          title: 'blog.acme.com at 4',
          top,
        },
        {
          keyword: 'social calendar',
          status: 'not_ranked',
          top: [
            { domain: 'notacme.com', title: 'notacme.com at 1' },
            { domain: 'acme.com.evil.io', title: 'acme.com.evil.io at 2' },
          ],
        },
        { keyword: 'auto poster', status: 'failed' },
      ]);
      expect(await open(id)).toMatchObject({ status: 'done', credits: 2 });
      expect(await left()).toBe(298);
      expect(lookups[0].cost).toBeCloseTo(0.016);
      expect((await service.getLookups('org', 'ranks')).lookups).toEqual([
        expect.objectContaining({ delivered: 2, ranked: 1 }),
      ]);
    });

    it('says how many results it could not read when the site is not found', async () => {
      const { service, googleResults, left, open } = setup();
      googleResults.mockImplementation(async (text: string) => ({
        results:
          text === 'post scheduler'
            ? [unreadable(1), at(2, 'other.com'), unreadable(3)]
            : text === 'social calendar'
            ? [unreadable(1), at(2, 'acme.com')]
            : [at(1, 'other.com')],
        cost: 0.008,
      }));

      const { id } = await service.checkRanks('org', ranks);

      const rows = (await open(id)).result;
      expect(rows[0]).toEqual({
        keyword: 'post scheduler',
        status: 'not_ranked',
        unread: 2,
        top: [
          { domain: null, title: 'Unreadable 1' },
          { domain: 'other.com', title: 'other.com at 2' },
          { domain: null, title: 'Unreadable 3' },
        ],
      });
      // found all the same, or everything was read: nothing to warn about
      expect(rows[1]).not.toHaveProperty('unread');
      expect(rows[2]).not.toHaveProperty('unread');
      // a page of results was delivered, so it is paid for
      expect(await left()).toBe(297);
    });

    it('costs nothing when no keyword could be checked', async () => {
      const { service, googleResults, left, open } = setup();
      googleResults.mockRejectedValue(new Error('down'));

      const { id } = await service.checkRanks('org', ranks);

      expect(await open(id)).toMatchObject({
        status: 'failed',
        credits: 0,
        result: null,
        error: expect.stringContaining('not charged'),
      });
      expect(await left()).toBe(300);
    });

    it('asks for all keywords at once, each only once', async () => {
      const { service, googleResults } = setup();
      const calls = held();
      googleResults.mockReturnValue(calls.promise);

      const running = service.checkRanks('org', ranks);
      await settled();

      expect(googleResults.mock.calls).toEqual(
        ranks.keywords.map((text) => [text, 'gb'])
      );
      calls.release({ results: [], cost: 0.008 });
      await running;
    });
  });

  describe('a weekly run', () => {
    const run = {
      trackerId: 'tracker-1',
      due: new Date(),
      next: new Date(),
      keywords: ranks.keywords,
    };

    it('is checked and charged the way a check the customer starts is', async () => {
      const { service, lookups, left } = setup();

      await service.checkRanks('org', ranks, run);

      expect(lookups).toEqual([
        expect.objectContaining({
          trackerId: 'tracker-1',
          reportDue: true,
          status: 'done',
          credits: 3,
          delivered: 3,
        }),
      ]);
      expect(await left()).toBe(297);
    });

    it('asks and charges nothing when another sweep took it', async () => {
      const { service, lookups, charge, googleResults } = setup();
      await service.checkRanks('org', ranks, run);
      charge.mockClear();
      googleResults.mockClear();

      expect(await service.checkRanks('org', ranks, run)).toBeUndefined();

      expect(lookups).toHaveLength(1);
      expect(charge).not.toHaveBeenCalled();
      expect(googleResults).not.toHaveBeenCalled();
    });
  });

  describe('credits and limits', () => {
    it('runs with exactly enough credits and refuses with one less', async () => {
      const enough = setup();
      enough.spend(295);
      await enough.service.searchKeywords('org', search);
      expect(await enough.left()).toBe(0);

      const short = setup();
      short.spend(296);
      await expect(
        short.service.searchKeywords('org', search)
      ).rejects.toMatchObject(status(409));
      short.spend(2);
      await expect(
        short.service.checkRanks('org', ranks)
      ).rejects.toMatchObject(status(409));
      expect(short.keywordIdeas).not.toHaveBeenCalled();
      expect(short.googleResults).not.toHaveBeenCalled();
      expect(short.lookups).toEqual([]);
    });

    it('gives a free workspace 30 credits', async () => {
      const { service, left } = setup({ pro: false });

      await service.searchKeywords('org', search);

      expect(await left()).toBe(25);
    });

    it('asks nothing when it cannot charge', async () => {
      const { service, charge, keywordIdeas, lookups } = setup();
      charge.mockRejectedValue(new Error('db'));

      await expect(service.searchKeywords('org', search)).rejects.toMatchObject(
        status(503)
      );

      expect(keywordIdeas).not.toHaveBeenCalled();
      expect(lookups[0]).toMatchObject({ status: 'failed', credits: 0 });
    });

    it('charges once when the button is pressed twice', async () => {
      const { service, left } = setup();

      const results = await Promise.allSettled([
        service.searchKeywords('org', search),
        service.searchKeywords('org', search),
      ]);

      expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
      expect((results[1] as PromiseRejectedResult).reason).toMatchObject(
        status(429)
      );
      expect(await left()).toBe(295);
    });

    it('allows one run of each kind at a time', async () => {
      const { service, keywordIdeas, left } = setup();
      const call = held();
      keywordIdeas.mockReturnValueOnce(call.promise);
      const first = service.searchKeywords('org', search);
      await settled();

      await expect(service.searchKeywords('org', search)).rejects.toMatchObject(
        status(429)
      );
      // neither the other kind nor another workspace is held up
      await service.checkRanks('org', ranks);
      await service.searchKeywords('other', search);

      call.release({ keywords: [keyword('scheduler', 900)], cost: 0.036 });
      await first;
      await service.searchKeywords('org', search);
      expect(await left()).toBe(300 - 5 - 3 - 5);
    });

    it('waits while a check is being started, both spend the same credits', async () => {
      const { service, checks, charge } = setup();

      await expect(
        checks.withStartLock('org', 'busy', () =>
          service.searchKeywords('org', search)
        )
      ).rejects.toMatchObject(status(429));

      expect(charge).not.toHaveBeenCalled();
    });

    it('counts the runs of a day under keys named like the rest', async () => {
      const { service } = setup();

      await service.searchKeywords('org', search);
      await service.checkRanks('org', ranks);

      const day = new Date().toISOString().slice(0, 10);
      expect([...mockCounts.keys()]).toEqual([
        `seoKeywords:org:${day}`,
        `seoRanks:org:${day}`,
      ]);
    });

    it('stops after 30 runs a day of one kind', async () => {
      const { service, charge } = setup();
      for (let i = 0; i < 30; i++) {
        await service.searchKeywords('org', search);
      }

      await expect(service.searchKeywords('org', search)).rejects.toMatchObject(
        status(429)
      );
      expect(charge).toHaveBeenCalledTimes(30);
      await service.checkRanks('org', ranks);
      await service.searchKeywords('other', search);
    });
  });

  describe('a run the server stopped in the middle of', () => {
    const cutOff = async (minutes: number) => {
      const made = setup();
      made.keywordIdeas.mockReturnValueOnce(held().promise);
      void made.service.searchKeywords('org', search);
      await settled();
      made.lookups[0].createdAt = dayjs().subtract(minutes, 'minute').toDate();
      return made;
    };

    it('is left alone while it may still finish', async () => {
      const { service, left } = await cutOff(4);

      const { lookups } = await service.getLookups('org', 'keywords');

      expect(lookups).toEqual([
        expect.objectContaining({ status: 'running', delivered: 0 }),
      ]);
      expect(await left()).toBe(295);
    });

    it('is closed and paid back by whoever looks next', async () => {
      const { service, left } = await cutOff(6);

      // looking at the other tab is enough
      await service.getLookups('org', 'ranks');

      expect(await left()).toBe(300);
      expect(await service.getLookup('org', 'lookup-1')).toMatchObject({
        status: 'failed',
        credits: 0,
        error: 'This did not finish. You were not charged.',
      });
    });

    it('does not block the next run', async () => {
      const { service, left } = await cutOff(6);

      await service.searchKeywords('org', search);

      expect(await left()).toBe(295);
    });
  });

  it('logs what was paid when the run cannot be saved', async () => {
    const { service, save } = setup();
    save.mockRejectedValueOnce(new Error('db'));

    await expect(service.searchKeywords('org', search)).rejects.toThrow('db');

    expect(console.error).toHaveBeenCalledWith(
      expect.stringMatching(/lookup-1.*0\.036/),
      expect.any(Error)
    );
  });

  describe('one balance for both tools', () => {
    it('gives back what a cut-off lookup holds before an AI check is priced', async () => {
      const { checks, lookups, keywordIdeas, service, spend, age, left } =
        setup();
      keywordIdeas.mockReturnValueOnce(held().promise);
      void service.searchKeywords('org', search);
      await settled();
      age(lookups, 6);
      spend(292);

      await checks.startCheck('org', check);

      // 300 - 292 - the 4 this check needs
      expect(await left()).toBe(4);
      expect(lookups[0]).toMatchObject({ status: 'failed', credits: 0 });
    });

    it('shows that balance on the AI search tab', async () => {
      const { checks, lookups, keywordIdeas, service, age } = setup();
      keywordIdeas.mockReturnValueOnce(held().promise);
      void service.searchKeywords('org', search);
      await settled();
      age(lookups, 6);

      expect((await checks.getChecks('org')).credits.left).toBe(300);
    });

    it.each([
      [
        'a keyword search',
        (made: ReturnType<typeof setup>) =>
          made.service.searchKeywords('org', search),
      ],
      [
        'the keyword tab',
        (made: ReturnType<typeof setup>) =>
          made.service.getLookups('org', 'keywords'),
      ],
    ])(
      'gives back what an abandoned AI check holds before %s',
      async (_, use) => {
        const made = setup();
        const { checks, checkRows, answers, spend, age } = made;
        await checks.startCheck('org', check);
        age([...checkRows, ...answers], 61);
        spend(294);

        await use(made);

        expect(checkRows[0]).toMatchObject({ status: 'failed', credits: 0 });
      }
    );

    it('lets a keyword search run on the credits of an abandoned AI check', async () => {
      const made = setup();
      const { checks, service, checkRows, answers, spend, age, left } = made;
      await checks.startCheck('org', check);
      age([...checkRows, ...answers], 61);
      // 2 left while the check holds its 4, 6 once it is closed
      spend(294);

      await service.searchKeywords('org', search);

      expect(await left()).toBe(1);
    });
  });

  it('shows a run to its own workspace only', async () => {
    const { service } = setup();
    const { id } = await service.searchKeywords('org', search);

    await expect(service.getLookup('other', id)).rejects.toMatchObject(
      status(404)
    );
    expect((await service.getLookups('other', 'keywords')).lookups).toEqual([]);
  });
});
