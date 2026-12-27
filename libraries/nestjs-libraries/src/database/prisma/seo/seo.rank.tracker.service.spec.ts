import dayjs from 'dayjs';
import { omit, sortBy } from 'lodash';
import { SerpResult } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { SeoLookupService } from './seo.lookup.service';
import { SeoRankTrackerService } from './seo.rank.tracker.service';
import { SeoService } from './seo.service';

const mockLocks = new Set<string>();
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    incr: async () => 1,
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
  const lookups: any[] = [];
  const trackers: any[] = [];
  const deleted = new Set<string>();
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

  const active = (id: string) =>
    trackers.find((t) => t.id === id && !t.deletedAt);
  const owned = (org: string, id: string) =>
    trackers.find(
      (t) => t.id === id && t.organizationId === org && !t.deletedAt
    );
  const live = (t: any) => !t.deletedAt && !deleted.has(t.organizationId);
  const ended = (p: any) => p.status === 'done' || p.status === 'failed';
  const changed = (rows: unknown[]) => ({ count: rows.length });
  let made = 0;
  const createLookup = async (organizationId: string, data: any) => {
    const lookup = {
      id: `lookup-${++made}`,
      organizationId,
      status: 'running',
      result: null,
      error: null,
      trackerId: null,
      reportDue: false,
      // rows made in one test are a millisecond apart
      createdAt: new Date(Date.now() + made),
      ...data,
    };
    lookups.push(lookup);
    return { id: lookup.id };
  };
  const end = (org: string, id?: string) => {
    lookups
      .filter(
        (p) =>
          p.organizationId === org && p.trackerId && (!id || p.trackerId === id)
      )
      .forEach((p) => (p.reportDue = false));
    const rows = trackers.filter(
      (t) => t.organizationId === org && !t.deletedAt && (!id || t.id === id)
    );
    rows.forEach((t) => (t.deletedAt = new Date()));
    return changed(rows);
  };
  const link = (org: string, lookupId: string, trackerId: string) => {
    const lookup = lookups.find(
      (p) => p.id === lookupId && p.organizationId === org
    );
    Object.assign(lookup, { trackerId, reportDue: false });
  };

  const repository = {
    createLookup,
    getLookup: async (org: string, id: string) => {
      const found = lookups.find(
        (p) => p.id === id && p.organizationId === org
      );
      return found ? omit(found, 'organizationId') : null;
    },
    getRunningLookups: async (org: string) =>
      lookups
        .filter((p) => p.organizationId === org && p.status === 'running')
        .map(({ id, kind, createdAt }) => ({ id, kind, createdAt })),
    getRunningChecks: async (): Promise<[]> => [],
    endLookup: async (org: string, id: string, data: any) => {
      const lookup = lookups.find(
        (p) => p.id === id && p.organizationId === org && p.status === 'running'
      );
      if (!lookup) {
        return;
      }
      Object.assign(lookup, data);
      charges = charges.flatMap((c) =>
        c.id !== id
          ? [c]
          : data.credits
          ? [{ ...c, credits: data.credits }]
          : []
      );
    },
    getRankTracker: jest.fn(async (org: string) => {
      const tracker = trackers.find(
        (t) => t.organizationId === org && !t.deletedAt
      );
      return tracker
        ? {
            ...tracker,
            lookups: sortBy(
              lookups.filter((p) => p.trackerId === tracker.id && ended(p)),
              (p) => -p.createdAt
            )
              .slice(0, 12)
              .map((p) => ({ ...p })),
          }
        : null;
    }),
    createRankTracker: async (org: string, data: any, lookupId: string) => {
      end(org);
      const tracker = {
        id: `tracker-${trackers.length + 1}`,
        organizationId: org,
        pausedReason: null,
        deletedAt: null,
        emailEnabled: true,
        updatedAt: new Date(),
        ...data,
      };
      trackers.push(tracker);
      link(org, lookupId, tracker.id);
      return { id: tracker.id };
    },
    retrackRankTracker: async (
      org: string,
      id: string,
      data: any,
      lookupId: string
    ) => {
      const tracker = owned(org, id);
      if (!tracker) {
        return changed([]);
      }
      Object.assign(tracker, data, { pausedReason: null });
      link(org, lookupId, id);
      return changed([tracker]);
    },
    updateRankTracker: async (org: string, id: string, data: any) => {
      const tracker = owned(org, id);
      Object.assign(tracker ?? {}, data);
      return changed(tracker ? [tracker] : []);
    },
    stopRankTracker: async (org: string, id: string) => end(org, id),
    createRunLookup: async (org: string, run: any, data: any) => {
      const tracker = owned(org, run.trackerId);
      if (
        !tracker ||
        tracker.pausedReason ||
        +tracker.nextRunAt !== +run.due ||
        tracker.keywords.join() !== run.keywords.join()
      ) {
        return;
      }
      tracker.nextRunAt = run.next;
      return createLookup(org, {
        ...data,
        trackerId: tracker.id,
        reportDue: true,
      });
    },
    getDueRankTrackers: jest.fn(async (take: number) =>
      trackers
        .filter((t) => live(t) && !t.pausedReason && +t.nextRunAt <= Date.now())
        .slice(0, take)
        .map((t) => ({ ...t }))
    ),
    getPausedRankTrackers: async (take: number) =>
      trackers
        .filter(
          (t) =>
            live(t) &&
            t.pausedReason &&
            +t.updatedAt <= Date.now() - 60 * 60 * 1000
        )
        .slice(0, take)
        .map((t) => ({ ...t })),
    pauseRankTracker: async (org: string, id: string, due: Date) => {
      const tracker = owned(org, id);
      if (!tracker || tracker.pausedReason || +tracker.nextRunAt !== +due) {
        return changed([]);
      }
      Object.assign(tracker, {
        pausedReason: 'credits',
        updatedAt: new Date(),
      });
      return changed([tracker]);
    },
    setRankTrackerPause: async (
      org: string,
      id: string,
      pausedReason: string | null
    ) => {
      const tracker = owned(org, id);
      if (tracker?.pausedReason) {
        Object.assign(tracker, { pausedReason, updatedAt: new Date() });
      }
      return changed(tracker ? [tracker] : []);
    },
    getRankRunsToReport: async (take: number) =>
      sortBy(
        lookups.filter(
          (p) =>
            p.reportDue &&
            ended(p) &&
            !deleted.has(p.organizationId) &&
            active(p.trackerId)
        ),
        (p) => p.createdAt
      )
        .filter(
          (p, i, rows) =>
            rows.findIndex((o) => o.trackerId === p.trackerId) === i
        )
        .slice(0, take)
        .map(({ organizationId, trackerId }) => ({
          organizationId,
          trackerId,
        })),
    claimRankReport: async (org: string, trackerId: string) => {
      const rows = lookups.filter(
        (p) =>
          p.organizationId === org &&
          p.trackerId === trackerId &&
          p.reportDue &&
          ended(p)
      );
      rows.forEach((p) => (p.reportDue = false));
      return changed(rows);
    },
  };

  const provider = { enabled: () => configured, googleResults };
  const subscription = {
    usedCredits: async (org: string, from: dayjs.Dayjs) =>
      charges
        .filter((c) => c.org === org && !dayjs(c.at).isBefore(from))
        .reduce((sum, c) => sum + c.credits, 0),
    chargeCredits: charge,
  };
  const seo = new SeoService(
    repository as never,
    provider as never,
    subscription as never,
    { enabled: () => true, hasActivePro: async () => true } as never,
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
    } as never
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

  return {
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
  process.env.POST0_SEO_ENABLED = 'true';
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
    const { check, service, lookups, tracked } = setup();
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

    expect(repository.getDueRankTrackers).toHaveBeenCalledWith(10);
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
