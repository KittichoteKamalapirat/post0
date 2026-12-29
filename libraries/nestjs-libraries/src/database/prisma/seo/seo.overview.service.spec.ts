import { SeoAuditRepository } from './seo.audit.repository';
import { SeoOverviewService } from './seo.overview.service';
import { SeoRepository } from './seo.repository';
import { SeoService } from './seo.service';
import { seoMemory } from './seo.website.memory';
import { SeoWebsiteService } from './seo.website.service';

jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {},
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

const day = (date: string) => new Date(`${date}T09:00:00Z`);

const setup = ({ used = 4, pro = true } = {}) => {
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
  // the provider is never asked anything by a read
  const provider = { enabled: () => true };
  const seo = new SeoService(
    repository,
    provider as never,
    {
      usedCredits: async () => used,
      extraCredits: async () => ({ extra: 0, covered: 0 }),
    } as never,
    { enabled: () => true, hasActivePro: async () => pro } as never,
    {} as never
  );
  const website = new SeoWebsiteService(
    repository,
    seo,
    {} as never,
    provider as never
  );
  const service = new SeoOverviewService(
    repository,
    new SeoAuditRepository(model, model, db.transaction as never),
    seo,
    website
  );

  const aiRun = (
    date: string,
    named: boolean[],
    { org = 'org', status = 'done' } = {}
  ) => {
    if (!db.data.seoTracker.some((p) => p.organizationId === org)) {
      db.data.seoTracker.push({
        id: `ai-${org}`,
        organizationId: org,
        deletedAt: null,
        pausedReason: null,
        brand: 'Acme',
        domain: 'acme.com',
        questions: ['Which tool?'],
        engines: ['chatgpt', 'gemini'],
        nextRunAt: new Date(),
        createdAt: new Date(),
      });
    }
    const id = `check-${org}-${date}`;
    db.data.seoCheck.push({
      id,
      organizationId: org,
      trackerId: `ai-${org}`,
      status,
      createdAt: day(date),
    });
    named.forEach((mentioned, index) =>
      db.data.seoAnswer.push({
        id: `${id}-${index}`,
        checkId: id,
        question: 'Which tool?',
        engine: index ? 'gemini' : 'chatgpt',
        status: 'answered',
        brands: JSON.stringify([{ name: 'Acme', own: true, mentioned }]),
        others: null,
      })
    );
  };

  type Found = number | 'no' | 'unread' | 'failed';
  const rankRun = (date: string, found: Record<string, Found>, org = 'org') => {
    let tracker = db.data.seoRankTracker.find((p) => p.organizationId === org);
    if (!tracker) {
      tracker = {
        id: `ranks-${org}`,
        organizationId: org,
        deletedAt: null,
        pausedReason: null,
        domain: 'acme.com',
        market: 'gb',
        keywords: [] as string[],
        emailEnabled: true,
        nextRunAt: new Date(),
        createdAt: new Date(),
      };
      db.data.seoRankTracker.push(tracker);
    }
    tracker.keywords = Object.keys(found);
    db.data.seoLookup.push({
      id: `rank-${org}-${date}`,
      organizationId: org,
      trackerId: tracker.id,
      kind: 'ranks',
      status: 'done',
      createdAt: day(date),
      input: JSON.stringify({ keywords: Object.keys(found) }),
      result: JSON.stringify(
        Object.entries(found).map(([keyword, at]) =>
          typeof at === 'number'
            ? { keyword, status: 'ranked', position: at, url: '', top: [] }
            : at === 'failed'
            ? { keyword, status: 'failed' }
            : {
                keyword,
                status: 'not_ranked',
                top: [],
                ...(at === 'unread' ? { unread: 1 } : {}),
              }
        )
      ),
    });
  };

  const audit = (
    date: string,
    score: number | null,
    { org = 'org', domain = 'acme.com', status = 'done' } = {}
  ) =>
    db.data.seoSiteAudit.push({
      id: `audit-${org}-${date}-${domain}`,
      organizationId: org,
      domain,
      status,
      score,
      createdAt: day(date),
    });

  const snapshot = (month: string, keywords: number, org = 'org') => {
    if (!db.data.seoWebsite.some((p) => p.organizationId === org)) {
      db.data.seoWebsite.push({
        organizationId: org,
        domain: 'acme.com',
        market: 'gb',
        nextRunAt: null,
        skippedReason: null,
      });
    }
    db.data.seoSiteSnapshot.push({
      organizationId: org,
      domain: 'acme.com',
      market: 'gb',
      month: day(`${month}-01`),
      keywords,
      top3: 0,
      from4To10: 0,
      from11To20: 0,
      from21To100: keywords,
      visits: keywords * 10,
      updatedAt: day(`${month}-01`),
    });
  };

  return { service, repository, db, aiRun, rankRun, audit, snapshot };
};

beforeEach(() => {
  process.env.POST0_SEO_ENABLED = 'true';
});

const none = { previous: null, first: null };

describe('the SEO overview', () => {
  it('says which blocks have nothing yet, for a new workspace', async () => {
    const { service } = setup();

    expect(await service.get('org')).toMatchObject({
      hasData: false,
      credits: { left: 296, monthly: true },
      ai: { brand: null, points: [], change: none },
      ranks: { domain: null, points: [], change: none },
      website: { site: null, points: [], suggested: null },
      audit: { domain: null, points: [], change: none },
    });
  });

  it('gives the AI score of each weekly check, and how it moved', async () => {
    const { service, aiRun } = setup();
    aiRun('2026-11-30', [false, false]);
    aiRun('2026-12-07', [true, false]);
    // nothing could be asked, so there is no point for it
    aiRun('2026-12-14', [], { status: 'failed' });
    aiRun('2026-12-21', [true, true]);

    const { ai, hasData } = await service.get('org');

    expect(hasData).toBe(true);
    expect(ai.brand).toBe('Acme');
    expect(ai.points).toEqual([
      { date: '2026-11-30T09:00:00.000Z', score: 0 },
      { date: '2026-12-07T09:00:00.000Z', score: 50 },
      { date: '2026-12-21T09:00:00.000Z', score: 100 },
    ]);
    expect(ai.change).toEqual({
      previous: { by: 50, since: '2026-12-07T09:00:00.000Z' },
      first: { by: 100, since: '2026-11-30T09:00:00.000Z' },
    });
  });

  it.each([
    ['the sweep paused them', { used: 4, pro: true }, 'credits'],
    ['free credits do not cover a week', { used: 29, pro: false }, null],
  ])('says both weekly checks are paused when %s', async (_, account, why) => {
    const { service, db, aiRun, rankRun } = setup(account);
    aiRun('2026-12-07', [true]);
    rankRun('2026-12-07', { planner: 3, calendar: 4 });
    db.data.seoTracker[0].pausedReason = why;
    db.data.seoRankTracker[0].pausedReason = why;

    const { ai, ranks } = await service.get('org');

    expect(ai.paused).toEqual({ weeklyCredits: 2 });
    expect(ranks.paused).toEqual({ weeklyCredits: 2 });
  });

  it('says nothing of a pause while the weekly checks can run', async () => {
    const { service, aiRun, rankRun } = setup();
    aiRun('2026-12-07', [true]);
    rankRun('2026-12-07', { planner: 3 });

    const { ai, ranks } = await service.get('org');

    expect(ai.paused).toBeNull();
    expect(ranks.paused).toBeNull();
  });

  it('reads each weekly check and its runs once', async () => {
    const { service, repository, aiRun, rankRun } = setup();
    aiRun('2026-12-07', [true]);
    rankRun('2026-12-07', { planner: 4 });
    const ai = jest.spyOn(repository, 'getTracker');
    const ranks = jest.spyOn(repository, 'getRankTracker');

    await service.get('org');

    expect(ai).toHaveBeenCalledTimes(1);
    expect(ranks).toHaveBeenCalledTimes(1);
  });

  it('counts the keywords in the top 10 and their average position', async () => {
    const { service, rankRun } = setup();
    rankRun('2026-12-07', { planner: 14, calendar: 3, poster: 'no' });
    rankRun('2026-12-14', { planner: 9, calendar: 4, poster: 30 });

    const { ranks } = await service.get('org');

    expect(ranks.domain).toBe('acme.com');
    expect(ranks.points).toEqual([
      {
        date: '2026-12-07T09:00:00.000Z',
        top10: 1,
        checked: 3,
        found: 2,
        averagePosition: 8.5,
      },
      {
        date: '2026-12-14T09:00:00.000Z',
        top10: 2,
        checked: 3,
        found: 3,
        averagePosition: 14.3,
      },
    ]);
    expect(ranks.change.previous).toEqual({
      by: 1,
      since: '2026-12-07T09:00:00.000Z',
    });
    // the rank tracking tab reads the keywords themselves
    expect(ranks).not.toHaveProperty('rows');
  });

  it('compares only the keywords that both rank checks could tell', async () => {
    const { service, rankRun } = setup();
    rankRun('2026-12-07', { planner: 5, calendar: 3, poster: 2 });
    // added, could not be checked, or not found among results that could not be
    // read: none of these says a keyword moved
    rankRun('2026-12-14', {
      planner: 5,
      calendar: 'unread',
      poster: 'failed',
      scheduler: 1,
    });

    const { ranks } = await service.get('org');

    expect(ranks.points[1]).toMatchObject({ top10: 2, checked: 2 });
    // the chart falls from 3 to 2, so the change has to say what it counted
    expect(ranks.change.previous).toEqual({
      by: 0,
      since: '2026-12-07T09:00:00.000Z',
      partial: true,
    });
  });

  it('says how many keywords the average position is over', async () => {
    const { service, rankRun } = setup();
    rankRun('2026-12-14', { planner: 2, calendar: 'no', poster: 'no' });

    const { ranks } = await service.get('org');

    expect(ranks.points).toEqual([
      {
        date: '2026-12-14T09:00:00.000Z',
        top10: 1,
        checked: 3,
        found: 1,
        averagePosition: 2,
      },
    ]);
  });

  it('gives the website numbers by month, and the audit score of one website', async () => {
    const { service, snapshot, audit } = setup();
    snapshot('2026-11', 90);
    snapshot('2026-12', 112);
    audit('2026-10-01', 40, { domain: 'www.acme.com' });
    audit('2026-11-01', 99, { domain: 'other.com' });
    audit('2026-11-15', 70);
    audit('2026-12-01', 82);
    audit('2026-12-20', null, { status: 'running' });

    const { website, audit: found } = await service.get('org');

    expect(website.change.keywords.previous).toEqual({
      by: 22,
      since: '2026-11-01T09:00:00.000Z',
    });
    expect(website.suggested).toEqual({ domain: 'acme.com', market: 'gb' });
    expect(found.domain).toBe('acme.com');
    expect(found.points).toEqual([
      { date: '2026-10-01T09:00:00.000Z', score: 40 },
      { date: '2026-11-15T09:00:00.000Z', score: 70 },
      { date: '2026-12-01T09:00:00.000Z', score: 82 },
    ]);
    expect(found.change).toEqual({
      previous: { by: 12, since: '2026-11-15T09:00:00.000Z' },
      first: { by: 42, since: '2026-10-01T09:00:00.000Z' },
    });
  });

  it.each([
    ['rank tracking', 'rankRun', { domain: 'acme.com', market: 'gb' }],
    ['the weekly AI check', 'aiRun', { domain: 'acme.com', market: 'us' }],
    ['a site audit', 'audit', { domain: 'acme.com', market: 'us' }],
  ])(
    'suggests the website of %s before the first load',
    async (_, what, to) => {
      const env = setup();
      if (what === 'rankRun') env.rankRun('2026-12-07', { planner: 1 });
      if (what === 'aiRun') env.aiRun('2026-12-07', [true]);
      if (what === 'audit') {
        env.audit('2026-12-07', 50, { domain: 'www.acme.com' });
      }

      expect((await env.service.get('org')).website.suggested).toEqual(to);
    }
  );

  it('shows a second workspace nothing of the first', async () => {
    const { service, aiRun, rankRun, audit, snapshot } = setup();
    aiRun('2026-12-07', [true]);
    rankRun('2026-12-07', { planner: 1 });
    audit('2026-12-07', 50);
    snapshot('2026-12', 112);

    expect((await service.get('org')).hasData).toBe(true);
    expect(await service.get('other')).toMatchObject({
      hasData: false,
      ai: { brand: null, points: [] },
      ranks: { domain: null, points: [] },
      website: { site: null, points: [], suggested: null },
      audit: { domain: null, points: [] },
    });
  });

  it('is not there with SEO off', async () => {
    process.env.POST0_SEO_ENABLED = 'false';

    await expect(setup().service.get('org')).rejects.toMatchObject({
      status: 404,
    });
  });
});
