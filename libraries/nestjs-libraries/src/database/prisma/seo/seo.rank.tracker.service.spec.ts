import dayjs from 'dayjs';
import { SerpResult } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { SeoLookupService } from './seo.lookup.service';
import { rankMemory } from './seo.rank.memory';
import { SeoRankTrackerService } from './seo.rank.tracker.service';
import { SeoWebsiteService } from './seo.website.service';
import { SeoService } from './seo.service';

const mockLocks = new Set<string>();
const mockCounts = new Map<string, number>();
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    incr: async (key: string) => {
      const count = (mockCounts.get(key) || 0) + 1;
      mockCounts.set(key, count);
      return count;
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
jest.mock(
  '@post0/nestjs-libraries/database/prisma/notifications/notification.service',
  () => ({ NotificationService: class {} })
);

const status = (code: number) => ({ status: code });
const KEYWORDS = ['post scheduler', 'social calendar'];
const inDays = (days: number) => dayjs().add(days, 'day');

// the rows the services read and write, kept in memory
const setup = ({ configured = true } = {}) => {
  const deleted = new Set<string>();
  // workspaces whose plan cannot be looked up
  const broken = new Set<string>();
  let charges: { id: string; org: string; at: Date; credits: number }[] = [];
  // where acme.com is for a keyword: a place, not found, or unreachable
  const places: Record<string, number | 'none' | 'fail'> = {
    'post scheduler': 8,
    'social calendar': 3,
  };

  const googleResults = jest.fn(async (keyword: string) => {
    const place = places[keyword] ?? 'none';
    if (place === 'fail') {
      throw new Error('unreachable');
    }
    const results: SerpResult[] =
      place === 'none'
        ? []
        : [
            {
              position: place,
              domain: 'acme.com',
              title: 'Acme',
              url: 'https://acme.com/a',
            },
          ];
    return { results, cost: 0.008 };
  });
  const charge = jest.fn(
    async (id: string, org: string, _type: string, credits: number) => {
      charges.push({ id, org, at: new Date(), credits });
    }
  );
  const bell = jest.fn(
    async (_org: string, _subject: string, _text: string) => undefined
  );
  const email = jest.fn(
    async (_org: string, _subject: string, _html: string) => undefined
  );

  const {
    lookups,
    trackers,
    repository: rows,
  } = rankMemory({
    deleted,
    settle: (id, credits) =>
      (charges = charges.flatMap((c) =>
        c.id !== id ? [c] : credits ? [{ ...c, credits }] : []
      )),
  });
  // the weekly AI check of a workspace, none unless a test sets one
  const ai = new Map<string, object>();
  const repository = {
    ...rows,
    getRunningChecks: async (): Promise<[]> => [],
    getTracker: async (org: string) => ai.get(org) ?? null,
  };

  const provider = { enabled: () => configured, googleResults };
  const subscription = {
    usedCredits: async (org: string, from: dayjs.Dayjs) =>
      charges
        .filter((c) => c.org === org && !dayjs(c.at).isBefore(from))
        .reduce((sum, c) => sum + c.credits, 0),
    chargeCredits: charge,
    extraCredits: async () => ({ extra: 0, covered: 0 }),
  };
  const seo = new SeoService(
    repository as never,
    provider as never,
    subscription as never,
    {
      enabled: () => true,
      hasActivePro: async (org: string) => {
        if (broken.has(org)) {
          throw new Error('no plan');
        }
        return true;
      },
    } as never,
    {} as never
  );
  const lookupService = new SeoLookupService(
    repository as never,
    seo,
    provider as never,
    subscription as never
  );
  const service = new SeoRankTrackerService(
    repository as never,
    seo,
    lookupService,
    provider as never,
    {
      inAppNotification: bell,
      sendWeeklyScoreEmails: email,
    } as never,
    new SeoWebsiteService(
      repository as never,
      seo,
      lookupService,
      provider as never
    )
  );

  // a rank check the customer ran and saw
  const check = async (org = 'org', keywords = KEYWORDS, extra = {}) => {
    const { id } = await lookupService.checkRanks(org, {
      domain: 'acme.com',
      keywords,
      market: 'us',
      ...extra,
    });
    return id as string;
  };
  const track = async (org = 'org') => {
    const lookupId = await check(org);
    return (await service.start(org, { lookupId })).id;
  };
  const tracked = async (org = 'org') => (await service.get(org)).tracker!;
  const makeDue = (org = 'org') =>
    trackers
      .filter((t) => t.organizationId === org && !t.deletedAt)
      .forEach((t) => (t.nextRunAt = inDays(-1).toDate()));
  const spend = (credits: number, org = 'org') =>
    charges.push({
      id: `spent-${charges.length}`,
      org,
      at: new Date(),
      credits,
    });
  const paid = (org = 'org') =>
    charges.filter((c) => c.org === org).map((c) => c.credits);

  const weeklyAiCheck = (inDaysFromNow: number, extra = {}, org = 'org') =>
    ai.set(org, {
      emailEnabled: true,
      pausedReason: null,
      nextRunAt: inDays(inDaysFromNow).toDate(),
      ...extra,
    });

  return {
    broken,
    weeklyAiCheck,
    service,
    lookups,
    trackers,
    places,
    repository,
    googleResults,
    charge,
    bell,
    email,
    check,
    track,
    tracked,
    makeDue,
    spend,
    paid,
    refund: () => (charges = []),
  };
};

beforeEach(() => {
  mockLocks.clear();
  mockCounts.clear();
  process.env.POST0_SEO_ENABLED = 'true';
  delete process.env.POST0_SEO_ORGS;
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.restoreAllMocks();
});
afterAll(() => {
  delete process.env.POST0_SEO_ENABLED;
});

describe('tracking the keywords of a finished rank check', () => {
  it('keeps its site and keywords, with it as the first point, for free', async () => {
    const { check, service, tracked, charge } = setup();
    const lookupId = await check();
    charge.mockClear();

    const { id } = await service.start('org', { lookupId });

    expect(charge).not.toHaveBeenCalled();
    const tracker = await tracked();
    expect(tracker).toMatchObject({
      id,
      domain: 'acme.com',
      market: 'us',
      keywords: KEYWORDS,
      weeklyCredits: 2,
      pausedReason: null,
      emailEnabled: true,
      latest: { lookupId, status: 'done' },
    });
    expect(tracker.rows.map((p) => [p.keyword, p.current?.position])).toEqual([
      ['post scheduler', 8],
      ['social calendar', 3],
    ]);
    const days = dayjs(tracker.nextRunAt).diff(dayjs(), 'hour') / 24;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThanOrEqual(7);
  });

  it('takes only a finished rank check of the same workspace', async () => {
    const { check, service, lookups } = setup();
    const theirs = await check('other');
    const mine = await check();

    await expect(
      service.start('org', { lookupId: theirs })
    ).rejects.toMatchObject(status(404));
    Object.assign(
      lookups.find((p) => p.id === mine),
      { kind: 'keywords' }
    );
    await expect(
      service.start('org', { lookupId: mine })
    ).rejects.toMatchObject(status(404));
    Object.assign(
      lookups.find((p) => p.id === mine),
      { kind: 'ranks', status: 'failed' }
    );
    await expect(
      service.start('org', { lookupId: mine })
    ).rejects.toMatchObject(status(400));

    expect((await service.get('org')).tracker).toBeNull();
  });

  // a check stored before its keywords were held to this
  it('takes no check whose keywords cannot be stored', async () => {
    const { check, service, lookups } = setup();
    const lookupId = await check();
    const lookup = lookups.find((p) => p.id === lookupId)!;
    lookup.input = lookup.input.replace('social calendar', 'social\\u0000');

    await expect(service.start('org', { lookupId })).rejects.toMatchObject(
      status(400)
    );

    expect((await service.get('org')).tracker).toBeNull();
  });

  it('does not exist while the switch is off, and needs a provider', async () => {
    const off = setup();
    delete process.env.POST0_SEO_ENABLED;
    for (const call of [
      () => off.service.get('org'),
      () => off.service.start('org', { lookupId: 'lookup-1' }),
      () => off.service.stop('org', 'tracker-1'),
      () => off.service.setEmail('org', 'tracker-1', { emailEnabled: false }),
      () => off.service.setKeywords('org', 'tracker-1', { keywords: ['a b'] }),
    ]) {
      await expect(call()).rejects.toMatchObject(status(404));
    }

    process.env.POST0_SEO_ENABLED = 'true';
    const bare = setup({ configured: false });
    await expect(
      bare.service.start('org', { lookupId: 'lookup-1' })
    ).rejects.toMatchObject(status(503));
  });

  it('keeps the history for a newer check of the same site and country', async () => {
    const { track, check, service, tracked, places, trackers } = setup();
    const id = await track();
    places['post scheduler'] = 4;
    const lookupId = await check('org', ['post scheduler', 'auto poster']);

    expect(await service.start('org', { lookupId })).toEqual({ id });

    expect(trackers).toHaveLength(1);
    const tracker = await tracked();
    expect(tracker.keywords).toEqual(['post scheduler', 'auto poster']);
    expect(tracker.rows[0]).toMatchObject({
      change: 'up',
      current: { position: 4 },
      previous: { position: 8 },
    });
    expect(tracker.rows[0].history.map((p) => p.position)).toEqual([8, 4]);
  });

  it.each([
    ['the same site', {}],
    ['another site', { market: 'gb' }],
  ])(
    'counts the week from the newest run when an older check of %s is tracked instead',
    async (_, extra) => {
      const { track, check, service, tracked, lookups } = setup();
      const older = await check('org', KEYWORDS, extra);
      lookups.find((p) => p.id === older)!.createdAt = inDays(-6).toDate();
      await track();

      await service.start('org', { lookupId: older });

      const hours = dayjs((await tracked()).nextRunAt).diff(dayjs(), 'hour');
      expect(hours / 24).toBeGreaterThan(6.9);
    }
  );

  it('tracks anew when another tab stopped tracking meanwhile', async () => {
    const { track, check, service, tracked, repository } = setup();
    const id = await track();
    const lookupId = await check();
    const read = repository.getRankTracker.getMockImplementation()!;
    repository.getRankTracker.mockImplementationOnce(async (org) => {
      const tracker = await read(org);
      await service.stop(org, tracker!.id);
      return tracker;
    });

    const next = await service.start('org', { lookupId });

    expect(next.id).not.toBe(id);
    expect(await tracked()).toMatchObject({ id: next.id, keywords: KEYWORDS });
  });

  it('starts over for another site or country', async () => {
    const { track, check, service, tracked, trackers } = setup();
    const id = await track();
    const lookupId = await check('org', KEYWORDS, { market: 'gb' });

    const next = await service.start('org', { lookupId });

    expect(next.id).not.toBe(id);
    expect(trackers.filter((t) => !t.deletedAt)).toHaveLength(1);
    expect((await tracked()).rows[0].history).toHaveLength(1);
  });

  it('changes what the next run checks, and stops', async () => {
    const { track, service, tracked } = setup();
    const id = await track();

    await service.setKeywords('org', id, {
      keywords: ['social calendar', 'auto poster'],
    });
    await service.setEmail('org', id, { emailEnabled: false });

    const tracker = await tracked();
    expect(tracker).toMatchObject({
      keywords: ['social calendar', 'auto poster'],
      weeklyCredits: 2,
      emailEnabled: false,
    });
    // a keyword added has no check behind it yet
    expect(tracker.rows[1]).toMatchObject({ current: null, change: null });

    await service.stop('org', id);
    expect((await service.get('org')).tracker).toBeNull();
  });

  it('lets no other workspace read or change it', async () => {
    const { track, service, tracked } = setup();
    const id = await track();
    const before = await tracked();

    expect((await service.get('other')).tracker).toBeNull();
    for (const call of [
      () => service.stop('other', id),
      () => service.setEmail('other', id, { emailEnabled: false }),
      () => service.setKeywords('other', id, { keywords: ['stolen'] }),
    ]) {
      await expect(call()).rejects.toMatchObject(status(404));
    }

    expect(await tracked()).toEqual(before);
  });
});

describe('the first weekly run with a weekly AI check on', () => {
  // how far off it is, in days
  const firstRunIn = async (env: ReturnType<typeof setup>) =>
    dayjs((await env.tracked()).nextRunAt).diff(dayjs(), 'minute') / (24 * 60);
  const anHourBefore = (days: number) => days - 1 / 24;

  it.each([
    ['is due in 5 days', 5, 5],
    ['is due in 7 days', 7, 7],
    // a run that close to the check just paid for says nothing new
    ['is due tomorrow', 1, 8],
    ['is overdue', -3, 4],
  ])('is an hour before an AI check that %s', async (_, due, expected) => {
    const env = setup();
    env.weeklyAiCheck(due);

    await env.track();

    expect(await firstRunIn(env)).toBeCloseTo(anHourBefore(expected), 2);
  });

  it.each([
    ['is paused', { pausedReason: 'credits' }],
    ['sends no email', { emailEnabled: false }],
  ])('is a week out when the AI check %s', async (_, extra) => {
    const env = setup();
    env.weeklyAiCheck(3, extra);
    env.weeklyAiCheck(3, {}, 'other');

    await env.track();

    expect(await firstRunIn(env)).toBeCloseTo(7, 2);
  });

  it('lines up again when other keywords are tracked instead', async () => {
    const env = setup();
    await env.track();
    env.weeklyAiCheck(5);

    await env.service.start('org', { lookupId: await env.check() });

    expect(await firstRunIn(env)).toBeCloseTo(anHourBefore(5), 2);
  });
});

describe('the weekly rank run', () => {
  it('checks a due tracker once and charges a credit a keyword, however many sweeps run', async () => {
    const { track, service, tracked, makeDue, paid, googleResults } = setup();
    await track();
    await service.startDueRuns();
    expect(paid()).toEqual([2]);
    makeDue();
    googleResults.mockClear();

    await Promise.all([service.startDueRuns(), service.startDueRuns()]);
    await service.startDueRuns();

    expect(paid()).toEqual([2, 2]);
    expect(googleResults).toHaveBeenCalledTimes(2);
    expect(dayjs((await tracked()).nextRunAt).isAfter(inDays(6))).toBe(true);
  });

  it('does not charge for a keyword that could not be checked', async () => {
    const { track, service, makeDue, paid, places, tracked } = setup();
    await track();
    places['social calendar'] = 'fail';
    makeDue();

    await service.startDueRuns();

    expect(paid()).toEqual([2, 1]);
    const [, calendar] = (await tracked()).rows;
    expect(calendar.current?.status).toBe('failed');
    expect(calendar.history.map((p) => p.position)).toEqual([3]);
  });

  it('pauses when credits are short, says so once, and goes on when they are back', async () => {
    const env = setup();
    const { track, service, tracked, makeDue, spend, bell, email } = env;
    await track();
    spend(297);
    makeDue();

    await service.startDueRuns();
    await service.startDueRuns();

    expect((await tracked()).pausedReason).toBe('credits');
    expect(env.paid()).toEqual([2, 297]);
    expect(bell).toHaveBeenCalledTimes(1);
    expect(email).toHaveBeenCalledTimes(1);
    expect(email.mock.calls[0][1]).toBe(
      'Your weekly Google rank tracking is paused'
    );

    env.refund();
    env.trackers[0].updatedAt = inDays(-1).toDate();
    await service.startDueRuns();

    expect((await tracked()).pausedReason).toBeNull();
    expect(env.paid()).toEqual([2]);
  });

  it('goes on to the others when one workspace fails', async () => {
    const { track, service, makeDue, paid, charge } = setup();
    await track('org');
    await track('other');
    makeDue('org');
    makeDue('other');
    charge.mockImplementationOnce(async () => {
      throw new Error('no charge');
    });

    await expect(service.startDueRuns()).resolves.toBeUndefined();

    expect([...paid('org'), ...paid('other')]).toEqual([2, 2, 2]);
  });

  it('takes ten in a cycle at most', async () => {
    const { service, repository } = setup();

    await service.startDueRuns();

    expect(repository.getDueRankTrackers).toHaveBeenCalledWith(10, undefined);
  });

  // one workspace each, the first the longest due
  const eleven = async (env: ReturnType<typeof setup>) => {
    for (let i = 0; i < 11; i++) {
      await env.track(`org-${i}`);
    }
    env.trackers.forEach((t, i) => (t.nextRunAt = inDays(i - 20).toDate()));
  };

  // two live rows got past the start lock
  it('runs only the newest of two trackers of a workspace, and stops the other', async () => {
    const env = setup();
    const id = await env.track();
    const older = {
      ...env.trackers[0],
      id: 'tracker-older',
      createdAt: inDays(-1).toDate(),
    };
    env.trackers.unshift(older);
    env.makeDue();

    await env.service.startDueRuns();

    expect(env.paid()).toEqual([2, 2]);
    expect(older.deletedAt).toBeTruthy();
    expect((await env.tracked()).id).toBe(id);
  });

  it('gets past ten that cannot be run', async () => {
    const env = setup();
    await eleven(env);
    env.trackers.slice(0, 10).forEach((t) => env.broken.add(t.organizationId));

    await env.service.startDueRuns();
    await env.service.startDueRuns();

    expect(env.paid('org-10')).toEqual([2, 2]);
  });

  it('tries one that could not be run again an hour later', async () => {
    const env = setup();
    await env.track();
    env.makeDue();
    env.broken.add('org');

    await env.service.startDueRuns();

    const minutes =
      dayjs(env.trackers[0].nextRunAt).diff(dayjs(), 'second') / 60;
    expect(minutes).toBeGreaterThan(59);
    expect(minutes).toBeLessThanOrEqual(60);
    expect(env.paid()).toEqual([2]);
  });

  it('waits, without a charge, once the day has had its 30 rank checks', async () => {
    const env = setup();
    await env.track();
    env.makeDue();
    mockCounts.set(`seoRanks:org:${dayjs().toISOString().slice(0, 10)}`, 30);

    await env.service.startDueRuns();

    expect(env.paid()).toEqual([2]);
    expect(env.lookups).toHaveLength(1);
    mockCounts.clear();
    env.makeDue();
    await env.service.startDueRuns();
    expect(env.paid()).toEqual([2, 2]);
  });

  it('waits, without a charge, while the customer runs a rank check', async () => {
    const env = setup();
    await env.track();
    env.makeDue();
    let answer: (value: unknown) => void;
    env.googleResults.mockImplementationOnce(
      () => new Promise((resolve) => (answer = resolve as never))
    );
    const byHand = env.check('org', ['auto poster']);
    // the check is stored and charged, its answer has not come
    await new Promise((resolve) => setImmediate(resolve));

    await env.service.startDueRuns();

    expect(env.paid()).toEqual([2, 1]);
    answer!({ results: [], cost: 0 });
    await byHand;
    env.makeDue();
    await env.service.startDueRuns();
    expect(env.paid()).toEqual([2, 1, 2]);
  });

  it('keeps the week of a run that was claimed and then failed', async () => {
    const env = setup();
    await env.track();
    env.makeDue();
    env.charge.mockRejectedValueOnce(new Error('billing'));

    await env.service.startDueRuns();

    const days = dayjs(env.trackers[0].nextRunAt).diff(dayjs(), 'hour') / 24;
    expect(days).toBeGreaterThan(6.9);
  });

  it('looks at a paused one it has not seen before the ten it just did', async () => {
    const env = setup();
    await eleven(env);
    env.trackers.forEach((t, i) =>
      Object.assign(t, {
        pausedReason: 'credits',
        updatedAt: inDays(i - 20).toDate(),
      })
    );
    // the last in line has credits again, the others do not
    env.trackers.slice(0, 10).forEach((t) => env.spend(300, t.organizationId));

    await env.service.startDueRuns();
    await env.service.startDueRuns();

    expect(env.paid('org-10')).toEqual([2, 2]);
  });

  it('runs and tells nothing while the switch is off', async () => {
    const { track, service, makeDue, paid, bell } = setup();
    await track();
    makeDue();
    delete process.env.POST0_SEO_ENABLED;

    await service.startDueRuns();
    await service.reportRuns();

    expect(paid()).toEqual([2]);
    expect(bell).not.toHaveBeenCalled();
  });

  it('neither closes nor tells of the runs of a workspace the list leaves out', async () => {
    const env = setup();
    // both have an ended weekly run to tell about
    for (const org of ['org', 'other']) {
      await env.track(org);
      env.makeDue(org);
    }
    // somewhere new, or there would be nothing to tell
    env.places['post scheduler'] = 3;
    await env.service.startDueRuns();
    // and another that the server dropped half way
    for (const run of env.lookups.filter((p) => p.reportDue)) {
      await env.repository.createLookup(run.organizationId, {
        kind: 'ranks',
        trackerId: run.trackerId,
        input: run.input,
        createdAt: dayjs().subtract(1, 'day').toDate(),
      });
    }
    process.env.POST0_SEO_ORGS = 'org';

    await env.service.closeCutOffRuns();
    await env.service.reportRuns();

    const orgsOf = (test: (run: (typeof env.lookups)[number]) => boolean) =>
      env.lookups.filter(test).map((p) => p.organizationId);
    expect(orgsOf((p) => p.status === 'running')).toEqual(['other']);
    expect(orgsOf((p) => p.reportDue)).toEqual(['other']);
    expect(env.bell.mock.calls.map(([org]) => org)).toEqual(['org']);
    expect(env.email.mock.calls.map(([org]) => org)).toEqual(['org']);
  });
});

describe('telling about a weekly rank run', () => {
  const ran = async () => {
    const env = setup();
    await env.track();
    env.places['post scheduler'] = 3;
    env.places['social calendar'] = 'none';
    env.makeDue();
    await env.service.startDueRuns();
    return env;
  };

  it('takes the website numbers of a weekly update along', async () => {
    const { service, email, repository } = await ran();
    Object.assign(repository, {
      claimWebsiteReport: async () => ({ count: 1 }),
      getWebsite: async () => ({ domain: 'acme.com', market: 'us' }),
      getSiteSnapshots: async () => [
        {
          month: new Date('2026-12-01T00:00:00Z'),
          keywords: 112,
          visits: 7,
        },
      ],
    });

    await service.reportRuns();

    const [, , html] = email.mock.calls[0];
    expect(html).toContain('post scheduler: up from 8 to 3');
    expect(html).toContain('Your website on Google');
  });

  it('rings the bell and emails once, with what moved', async () => {
    const { service, bell, email } = await ran();

    await service.reportRuns();
    await service.reportRuns();

    expect(bell).toHaveBeenCalledTimes(1);
    expect(email).toHaveBeenCalledTimes(1);
    const [org, subject, html] = email.mock.calls[0];
    expect(org).toBe('org');
    expect(subject).toBe('Your Google rank this week: 1 up, 1 down');
    expect(html).toContain('post scheduler: up from 8 to 3');
    expect(html).toContain('United States (English)');
  });

  it('only rings the bell with the email off', async () => {
    const { service, bell, email, trackers } = await ran();
    trackers[0].emailEnabled = false;

    await service.reportRuns();

    expect(bell).toHaveBeenCalledTimes(1);
    expect(email).not.toHaveBeenCalled();
  });

  it('tells nothing of tracking that was stopped', async () => {
    const { service, bell, trackers } = await ran();
    await service.stop('org', trackers[0].id);

    await service.reportRuns();

    expect(bell).not.toHaveBeenCalled();
  });

  it('hands its part to the weekly AI email once, and then sends none of its own', async () => {
    const { service, bell } = await ran();

    expect(await service.claimForEmail('org')).toMatchObject({
      domain: 'acme.com',
      place: 'United States (English)',
      depth: 30,
      rows: [{ change: 'up' }, { change: 'down' }],
    });
    expect(await service.claimForEmail('org')).toBeNull();
    await service.reportRuns();

    expect(bell).not.toHaveBeenCalled();
  });

  it('hands nothing over with its email off, or when it cannot be read', async () => {
    const env = await ran();
    env.trackers[0].emailEnabled = false;
    expect(await env.service.claimForEmail('org')).toBeNull();
    env.trackers[0].emailEnabled = true;
    env.repository.getRankTracker.mockRejectedValueOnce(new Error('no db'));
    expect(await env.service.claimForEmail('org')).toBeNull();

    expect(await env.service.claimForEmail('org')).not.toBeNull();
  });

  it('is worth a wait only while a run is about to happen', async () => {
    const { service, trackers, repository } = await ran();
    const soon = () => service.dueSoon('org');

    expect(await soon()).toBe(false);
    trackers[0].nextRunAt = dayjs().add(30, 'minute').toDate();
    expect(await soon()).toBe(true);
    for (const off of [{ pausedReason: 'credits' }, { emailEnabled: false }]) {
      Object.assign(trackers[0], off);
      expect(await soon()).toBe(false);
      Object.assign(trackers[0], { pausedReason: null, emailEnabled: true });
    }
    expect(await service.dueSoon('other')).toBe(false);
    repository.getRankTracker.mockRejectedValueOnce(new Error('no db'));
    expect(await soon()).toBe(false);
  });
});
