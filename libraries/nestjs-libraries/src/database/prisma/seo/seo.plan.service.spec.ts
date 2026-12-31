import 'reflect-metadata';
import { SeoAuditRepository } from './seo.audit.repository';
import { seoMemory } from './seo.website.memory';
import { NO_WEBSITE_NUMBERS } from './seo.lookup.service';
import { SeoPlanService } from './seo.plan.service';
import { SeoRepository } from './seo.repository';
import { SeoService } from './seo.service';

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

const NOW = '2026-12-15T12:00:00Z';
const day = (value: string) => new Date(`${value}T09:00:00Z`);

const setup = () => {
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
  const audits = new SeoAuditRepository(model, model, db.transaction as never);
  const service = new SeoPlanService(
    repository,
    audits,
    new SeoService(repository, null!, null!, null!, null!)
  );
  return { db, service, repository, audits };
};
type Data = ReturnType<typeof setup>['db']['data'];

const brands = (rival: boolean, own = false) =>
  JSON.stringify([
    { name: 'Acme', own: true, mentioned: own, cited: false, first: null },
    { name: 'Buffer', own: false, mentioned: rival, cited: false, first: null },
  ]);

// a finished AI check of two questions that name a rival and not the customer
const check = (
  data: Data,
  organizationId: string,
  id: string,
  {
    own = false,
    createdAt = day('2026-12-14'),
    trackerId = null,
    questions,
  } = {} as {
    own?: boolean;
    createdAt?: Date;
    trackerId?: string | null;
    // each question and whether its answer names the customer
    questions?: [string, boolean][];
  }
) => {
  data.seoCheck.push({
    id,
    organizationId,
    trackerId,
    brand: 'Acme',
    domain: 'acme.com',
    competitors: '[]',
    status: 'done',
    createdAt,
  });
  const asked: [string, boolean][] = questions ?? [
    ['Which tool?', own],
    ['Which app?', own],
  ];
  asked.forEach(([question, named], index) => {
    data.seoAnswer.push({
      checkId: id,
      question,
      engine: 'chatgpt',
      status: 'answered',
      citations: '[]',
      brands: brands(true, named),
      others: '[]',
      // a millisecond apart in the order asked, as a check writes them
      createdAt: new Date(createdAt.getTime() + index),
    });
  });
};

const ranks = (positions: [string, number][]) =>
  JSON.stringify(
    positions.map(([keyword, position]) => ({
      keyword,
      status: 'ranked',
      position,
      url: null,
      title: keyword,
      top: [],
    }))
  );

const rankLookup = (
  data: Data,
  id: string,
  positions: [string, number][],
  createdAt: Date,
  trackerId: string | null = null
) =>
  data.seoLookup.push({
    id,
    organizationId: 'org',
    trackerId,
    kind: 'ranks',
    status: 'done',
    input: JSON.stringify({
      domain: 'acme.com',
      market: 'gb',
      keywords: positions.map(([keyword]) => keyword),
    }),
    result: ranks(positions),
    createdAt,
  });

// everything the plan reads, for one workspace
const stored = (data: Data) => {
  data.seoTracker.push({
    id: 'ai',
    organizationId: 'org',
    deletedAt: null,
    brand: 'Acme',
    domain: 'acme.com',
    questions: ['Which tool?', 'Which app?'],
    engines: ['chatgpt'],
  });
  check(data, 'org', 'tracked', { trackerId: 'ai' });
  data.seoRankTracker.push({
    id: 'rank',
    organizationId: 'org',
    deletedAt: null,
    domain: 'acme.com',
    market: 'gb',
    keywords: ['social planner'],
    nextRunAt: day('2026-12-21'),
    createdAt: day('2026-12-01'),
  });
  rankLookup(
    data,
    'before',
    [['social planner', 4]],
    day('2026-12-07'),
    'rank'
  );
  rankLookup(data, 'after', [['social planner', 9]], day('2026-12-14'), 'rank');
  data.seoWebsite.push({
    organizationId: 'org',
    domain: 'acme.com',
    market: 'gb',
  });
  const month = (value: string, searches: object[] | null, listed = value) =>
    data.seoSiteSnapshot.push({
      organizationId: 'org',
      domain: 'acme.com',
      market: 'gb',
      month: day(value),
      keywords: 12,
      top3: 0,
      from4To10: 0,
      from11To20: 1,
      from21To100: 11,
      updatedAt: day(listed),
      searches: searches && JSON.stringify(searches),
      searchesAt: searches && day(listed),
    });
  month(
    '2026-11-01',
    [{ keyword: 'reels planner', position: 12, volume: 480 }],
    // a list older than 5 weeks would give no advice
    '2026-11-20'
  );
  // loaded without a list, so the one before still stands
  month('2026-12-01', null);
  data.seoSiteAudit.push({
    id: 'audit',
    organizationId: 'org',
    domain: 'acme.com',
    status: 'done',
    score: 80,
    createdAt: day('2026-12-12'),
    report: {
      pages: { total: 4, problem: 1, warning: 0, fine: 3 },
      issues: [
        { kind: 'title_missing', pages: [{ url: 'https://acme.com/a' }] },
      ],
    },
  });
};

const keys = (items: { key: string }[]) => items.map((p) => p.key);

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date(NOW));
  process.env.POST0_SEO_ENABLED = 'true';
});
afterEach(() => {
  jest.useRealTimers();
});

describe('the plan of a workspace', () => {
  it('is made from what it has stored', async () => {
    const { db, service } = setup();
    stored(db.data);

    const plan = await service.get('org');

    expect(keys(plan.next)).toEqual([
      'compare:buffer',
      'rank_fell:acme.com:gb:social planner',
      'fix_site:acme.com:title_missing',
    ]);
    expect(keys(plan.more)).toEqual([
      'page_two:acme.com:gb:reels planner',
      'answer:Which tool?',
      'answer:Which app?',
    ]);
    expect(plan.done).toEqual([]);
    expect(plan.detail.searches?.rows).toHaveLength(1);
    expect(plan.detail.ranks?.keywords).toEqual([
      { keyword: 'social planner', status: 'ranked', position: 9 },
    ]);
  });

  it('keeps the questions in the order they were asked, however stored', async () => {
    const { db, service } = setup();
    stored(db.data);
    // Postgres gives them in the order they were last written, not asked
    db.data.seoAnswer.reverse();

    const plan = await service.get('org');

    expect(plan.detail.ai?.questions.map((p) => p.question)).toEqual([
      'Which tool?',
      'Which app?',
    ]);
    expect(keys(plan.more)).toEqual([
      'page_two:acme.com:gb:reels planner',
      'answer:Which tool?',
      'answer:Which app?',
    ]);
  });

  it('shows a second workspace none of it', async () => {
    const { db, service } = setup();
    stored(db.data);

    const plan = await service.get('other');

    expect(keys(plan.next)).toEqual([
      'start_ai',
      'load_website',
      'start_audit',
    ]);
    expect(plan.detail).toEqual({
      ai: null,
      ranks: null,
      searches: null,
      audit: null,
    });
  });

  it('reads the last check and rank check run by hand without weekly ones', async () => {
    const { db, service } = setup();
    check(db.data, 'org', 'old', { own: true, createdAt: day('2026-12-01') });
    check(db.data, 'org', 'new', { createdAt: day('2026-12-10') });
    rankLookup(db.data, 'once', [['social planner', 14]], day('2026-12-09'));
    db.data.seoLookup.push({
      id: 'ideas',
      organizationId: 'org',
      kind: 'keywords',
      status: 'done',
      input: JSON.stringify({ keyword: 'social planner', market: 'gb' }),
      result: JSON.stringify([{ keyword: 'social planner', volume: 90 }]),
      createdAt: day('2026-12-09'),
    });

    const plan = await service.get('org');

    expect(plan.next.map((p) => p.kind)).toEqual([
      'compare',
      'rank_low',
      'start_audit',
    ]);
    expect(plan.more.map((p) => p.kind)).toEqual(
      expect.arrayContaining(['start_ai', 'start_ranks', 'load_website'])
    );
    expect(plan.more).toContainEqual(
      expect.objectContaining({ kind: 'start_ai', checkId: 'new' })
    );
  });

  it.each([
    ['gb', true],
    ['us', false],
  ])(
    'asks for easier keywords than one a UK check missed, on %s searches: %s',
    async (market, advised) => {
      const { db, service } = setup();
      db.data.seoLookup.push({
        id: 'ranks',
        organizationId: 'org',
        kind: 'ranks',
        status: 'done',
        input: JSON.stringify({
          domain: 'acme.com',
          market: 'gb',
          keywords: ['social media'],
        }),
        result: JSON.stringify([
          { keyword: 'social media', status: 'not_ranked', top: [] },
        ]),
        createdAt: day('2026-12-14'),
      });
      db.data.seoLookup.push({
        id: 'ideas',
        organizationId: 'org',
        kind: 'keywords',
        status: 'done',
        input: JSON.stringify({ keyword: 'social media', market }),
        result: JSON.stringify([{ keyword: 'social media', volume: 90500 }]),
        createdAt: day('2026-12-14'),
      });

      const { next, more } = await service.get('org');

      expect([...next, ...more].some((p) => p.kind === 'easier')).toBe(advised);
    }
  );

  it('is not there with SEO off', async () => {
    process.env.POST0_SEO_ENABLED = 'false';

    await expect(setup().service.get('org')).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('one request for the plan', () => {
  // it is asked for every few seconds while a check runs
  it('reads each thing once, however many answers it feeds', async () => {
    const { db, service, repository, audits } = setup();
    stored(db.data);
    const reads = [
      jest.spyOn(repository, 'getTracker'),
      jest.spyOn(repository, 'getChecks'),
      jest.spyOn(repository, 'getRankTracker'),
      jest.spyOn(repository, 'getWebsite'),
      jest.spyOn(audits, 'getAudits'),
      jest.spyOn(audits, 'getAudit'),
    ];

    await service.get('org');

    expect(reads.map((p) => p.mock.calls.length)).toEqual([1, 1, 1, 1, 1, 1]);
  });
});

describe('the step under each answer', () => {
  // the rival's website, checked after the customer's own
  const rivalChecked = (data: Data) =>
    data.seoSiteAudit.push({
      id: 'rival',
      organizationId: 'org',
      domain: 'rival.example',
      status: 'done',
      score: 95,
      createdAt: day('2026-12-15'),
      report: { limit: null, issues: [] },
    });
  // the weekly AI check is about another brand than the website followed
  const otherBrandAsked = (data: Data) => {
    Object.assign(data.seoTracker[0], {
      brand: 'Other',
      domain: 'other.example',
    });
    Object.assign(data.seoCheck[0], {
      brand: 'Other',
      domain: 'other.example',
    });
  };
  const handChecked = (data: Data, id: string, createdAt: Date) =>
    check(data, 'org', id, { createdAt });

  it('is about the website checked for the answers, not the one checked last', async () => {
    const { db, service } = setup();
    stored(db.data);
    rivalChecked(db.data);

    const { verdicts, steps } = await service.get('org');

    expect(verdicts.domain).toBe('acme.com');
    expect(steps.site).toMatchObject({
      kind: 'fix_site',
      domain: 'acme.com',
      issue: 'title_missing',
    });
  });

  it('can be marked done, with the number it had', async () => {
    const { db, service } = setup();
    stored(db.data);
    rivalChecked(db.data);
    const { steps } = await service.get('org');

    await service.markDone('org', { key: steps.site!.key });

    expect(db.data.seoPlanDone[0]).toMatchObject({
      key: 'fix_site:acme.com:title_missing',
      value: 1,
      valueAt: day('2026-12-12'),
    });
    expect((await service.get('org')).steps.site).toBeUndefined();
  });

  it('never speaks of another brand than the website’s', async () => {
    const { db, service } = setup();
    stored(db.data);
    otherBrandAsked(db.data);

    const { verdicts, steps } = await service.get('org');

    expect(verdicts.ai).toEqual({ kind: 'unchecked' });
    // the one weekly check is taken, so the step is a check by hand
    expect(steps.ai).toMatchObject({ kind: 'start_ai', checkId: null });
  });

  it('sets AI advice done against a later check of the same brand', async () => {
    const { db, service } = setup();
    stored(db.data);
    otherBrandAsked(db.data);
    handChecked(db.data, 'hand', day('2026-12-10'));
    const { steps } = await service.get('org');
    expect(steps.ai).toMatchObject({ kind: 'compare', brand: 'Acme' });

    await service.markDone('org', { key: steps.ai!.key });
    handChecked(db.data, 'later', day('2026-12-21'));
    jest.setSystemTime(new Date('2026-12-22T12:00:00Z'));

    const [done] = (await service.get('org')).done;
    expect(done.unmeasured).toBeNull();
    expect([done.before?.value, done.now?.value]).toEqual([0, 0]);
  });
});

describe('the three answers of a workspace', () => {
  const audit = (
    data: Data,
    status: string,
    domain = 'acme.com',
    createdAt = day('2026-12-14')
  ) =>
    data.seoSiteAudit.push({
      id: `${status}:${domain}`,
      organizationId: 'org',
      domain,
      status,
      score: status === 'done' ? 90 : null,
      createdAt,
      report:
        status === 'done'
          ? {
              limit: null,
              pages: { total: 4, problem: 0, warning: 1, fine: 3 },
              issues: [],
            }
          : null,
    });
  const asking = (data: Data, domain = 'acme.com') =>
    data.seoCheck.push({
      id: 'asking',
      organizationId: 'org',
      trackerId: null,
      brand: 'Acme',
      domain,
      competitors: '[]',
      status: 'running',
      createdAt: new Date(NOW),
    });
  const loading = (data: Data, createdAt = new Date(NOW)) =>
    data.seoLookup.push({
      id: 'loading',
      organizationId: 'org',
      kind: 'website',
      status: 'running',
      input: JSON.stringify({ domain: 'acme.com', market: 'gb' }),
      createdAt,
    });
  const unchecked = {
    ai: { kind: 'unchecked' },
    google: { kind: 'unchecked' },
    site: { kind: 'unchecked' },
  };

  const answers = async (arrange: (data: Data) => void) => {
    const { db, service } = setup();
    arrange(db.data);
    return (await service.get('org')).verdicts;
  };

  it('answers from a check run by hand after the weekly one', async () => {
    const verdicts = await answers((data) => {
      stored(data);
      check(data, 'org', 'hand', { own: true, createdAt: day('2026-12-15') });
    });

    expect(verdicts.ai).toMatchObject({
      kind: 'yes',
      named: 2,
      answered: 2,
      date: day('2026-12-15').toISOString(),
    });
  });

  it.each([
    ['run before the weekly one', { createdAt: day('2026-12-10') }, 'acme.com'],
    ['of another website', { createdAt: day('2026-12-15') }, 'other.example'],
  ])('keeps the weekly answer over a check %s', async (_, made, domain) => {
    const verdicts = await answers((data) => {
      stored(data);
      check(data, 'org', 'hand', { own: true, ...made });
      data.seoCheck[data.seoCheck.length - 1].domain = domain;
    });

    expect(verdicts.ai).toMatchObject({
      kind: 'not_yet',
      date: day('2026-12-14').toISOString(),
    });
  });

  it('has nothing for a new workspace', async () => {
    expect(await answers(() => null)).toEqual({
      domain: null,
      started: false,
      ...unchecked,
    });
  });

  it('answers all three from what is stored', async () => {
    const verdicts = await answers((data) => {
      stored(data);
      Object.assign(data.seoSiteSnapshot[1], {
        keywords: 66,
        top3: 0,
        from4To10: 0,
        from11To20: 4,
        from21To100: 62,
        updatedAt: day('2026-12-13'),
      });
      Object.assign(data.seoSiteAudit[0].report, {
        pages: { total: 4, problem: 1, warning: 0, fine: 3 },
      });
    });

    expect(verdicts).toMatchObject({
      domain: 'acme.com',
      started: true,
      ai: { kind: 'not_yet', named: 0, answered: 2, questions: 2 },
      google: { kind: 'page', page: 2, searches: 66, market: 'gb' },
      site: { kind: 'mostly', score: 80 },
    });
  });

  it('shows a first run as it goes, one answer at a time', async () => {
    expect(await answers((data) => audit(data, 'running'))).toMatchObject({
      domain: 'acme.com',
      started: true,
      site: { kind: 'checking' },
      ai: { kind: 'unchecked' },
    });
    expect(
      await answers((data) => {
        audit(data, 'done');
        asking(data);
        loading(data);
      })
    ).toMatchObject({
      site: { kind: 'yes', score: 90 },
      ai: { kind: 'checking', checkId: 'asking' },
      google: { kind: 'checking' },
    });
  });

  it('does not wait for a website load that was cut off', async () => {
    const verdicts = await answers((data) => {
      audit(data, 'done');
      loading(data, day('2026-12-15'));
    });

    expect(verdicts.google).toMatchObject({
      kind: 'failed',
      reason: 'This did not finish. You were not charged.',
    });
  });

  // the first visit says why, as nothing else there does
  it('keeps the first visit after a run of nothing but failures', async () => {
    expect(await answers((data) => audit(data, 'failed'))).toEqual({
      domain: 'acme.com',
      started: false,
      ...unchecked,
      site: {
        kind: 'failed',
        date: day('2026-12-14').toISOString(),
        reason: undefined,
      },
    });
  });

  it('answers about the website followed and no other', async () => {
    const verdicts = await answers((data) => {
      data.seoWebsite.push({
        organizationId: 'org',
        domain: 'shop.example',
        market: 'gb',
      });
      // all of these are of acme.com
      check(data, 'org', 'acme');
      audit(data, 'done');
      asking(data);
    });

    expect(verdicts).toEqual({
      domain: 'shop.example',
      started: true,
      ...unchecked,
    });
  });

  it('reads a website with and without www as one', async () => {
    const verdicts = await answers((data) => {
      check(data, 'org', 'acme');
      audit(data, 'done', 'www.acme.com');
    });

    expect(verdicts).toMatchObject({
      domain: 'acme.com',
      ai: { kind: 'not_yet' },
      site: { kind: 'yes' },
    });
  });

  it('tells a second workspace nothing of the first', async () => {
    const { db, service } = setup();
    stored(db.data);

    expect((await service.get('other')).verdicts).toEqual({
      domain: null,
      started: false,
      ...unchecked,
    });
  });

  // a first load that finds nothing keeps no numbers and follows no website
  const foundNothing = (data: Data, createdAt = day('2026-12-14')) =>
    data.seoLookup.push({
      id: 'nothing',
      organizationId: 'org',
      kind: 'website',
      status: 'failed',
      input: JSON.stringify({
        domain: 'acme.com',
        market: 'gb',
        history: false,
      }),
      error: NO_WEBSITE_NUMBERS,
      createdAt,
    });

  it('says Google does not show a website whose load found nothing', async () => {
    const verdicts = await answers((data) => {
      audit(data, 'done');
      foundNothing(data);
    });

    expect(verdicts.google).toEqual({
      kind: 'not_yet',
      market: 'gb',
      searches: 0,
      date: '2026-12-14T09:00:00.000Z',
    });
  });

  it('offers another country where a load found nothing', async () => {
    const { db, service } = setup();
    audit(db.data, 'done');
    foundNothing(db.data);

    const { steps } = await service.get('org');

    expect(steps.google).toMatchObject({
      kind: 'other_country',
      domain: 'acme.com',
      market: 'gb',
    });
  });

  it.each([
    [
      'of another website',
      (data: Data) => {
        audit(data, 'done', 'other.example');
        foundNothing(data);
      },
    ],
    [
      'older than five weeks',
      (data: Data) => {
        audit(data, 'done');
        foundNothing(data, day('2026-11-01'));
      },
    ],
  ])('has no Google answer from an empty load %s', async (_, arrange) => {
    expect((await answers(arrange)).google.kind).toMatch(/unchecked|stale/);
  });
});

describe('an answer there is none of, or an old one', () => {
  const at = (value: string) => day(value).toISOString();
  const TURNED_AWAY =
    'This website turned our checker away (error 403). It may be blocking tools like ours.';
  const NOT_READ =
    'We could not read the numbers. Nothing was charged. Please try again later.';
  const failedAudit = (data: Data, createdAt: Date) =>
    data.seoSiteAudit.push({
      id: 'refused',
      organizationId: 'org',
      domain: 'acme.com',
      status: 'failed',
      score: null,
      error: TURNED_AWAY,
      report: null,
      createdAt,
    });
  const failedCheck = (data: Data, createdAt: Date) =>
    data.seoCheck.push({
      id: 'unheard',
      organizationId: 'org',
      trackerId: null,
      brand: 'Acme',
      domain: 'acme.com',
      competitors: '[]',
      status: 'failed',
      createdAt,
    });
  const failedLoad = (data: Data, createdAt: Date, history = false) =>
    data.seoLookup.push({
      id: 'unread',
      organizationId: 'org',
      kind: 'website',
      status: 'failed',
      input: JSON.stringify({ domain: 'acme.com', market: 'gb', history }),
      error: NOT_READ,
      credits: 0,
      createdAt,
    });

  it('says how old what it has is, and offers to bring each up to date', async () => {
    const { db, service } = setup();
    stored(db.data);
    jest.setSystemTime(new Date('2027-02-01T12:00:00Z'));

    const { verdicts, steps } = await service.get('org');

    expect(verdicts).toMatchObject({
      ai: { kind: 'stale', date: at('2026-12-14') },
      google: { kind: 'stale', date: at('2026-12-01'), market: 'gb' },
      site: { kind: 'stale', date: at('2026-12-12') },
    });
    expect(steps.ai).toMatchObject({ kind: 'start_ai', checkId: null });
    expect(steps.google).toMatchObject({
      kind: 'update_website',
      domain: 'acme.com',
      measuredAt: at('2026-12-01'),
    });
    expect(steps.site).toMatchObject({ kind: 'start_audit' });
  });

  it('says that what it tried failed, and why', async () => {
    const { db, service } = setup();
    db.data.seoWebsite.push({
      organizationId: 'org',
      domain: 'acme.com',
      market: 'gb',
    });
    failedCheck(db.data, day('2026-12-14'));
    failedLoad(db.data, day('2026-12-14'));
    failedAudit(db.data, day('2026-12-14'));

    const { verdicts, steps } = await service.get('org');

    expect(verdicts).toMatchObject({
      ai: { kind: 'failed', date: at('2026-12-14') },
      google: { kind: 'failed', date: at('2026-12-14'), reason: NOT_READ },
      site: { kind: 'failed', date: at('2026-12-14'), reason: TURNED_AWAY },
    });
    expect(steps.ai).toMatchObject({ kind: 'start_ai', checkId: null });
    expect(steps.site).toMatchObject({ kind: 'start_audit' });
  });

  it('says when no assistant gave an answer', async () => {
    const { db, service } = setup();
    check(db.data, 'org', 'silent');
    db.data.seoAnswer.forEach((p) => (p.status = 'no_answer'));

    const { verdicts, steps } = await service.get('org');

    expect(verdicts.ai).toEqual({
      kind: 'unanswered',
      date: at('2026-12-14'),
    });
    expect(steps.ai).toMatchObject({ kind: 'start_ai', checkId: null });
  });

  it('keeps the older answer and says that a newer try did not work', async () => {
    const { db, service } = setup();
    stored(db.data);
    failedCheck(db.data, day('2026-12-15'));
    failedLoad(db.data, day('2026-12-15'));
    failedAudit(db.data, day('2026-12-15'));

    const { verdicts } = await service.get('org');

    const missed = { kind: 'failed', date: at('2026-12-15') };
    expect(verdicts).toMatchObject({
      ai: { kind: 'not_yet', missed: { ...missed, reason: null } },
      google: { kind: 'page', missed: { ...missed, reason: NOT_READ } },
      site: { score: 80, missed: { ...missed, reason: TURNED_AWAY } },
    });
  });

  it('says that a newer check was cut short', async () => {
    const { db, service } = setup();
    stored(db.data);
    db.data.seoSiteAudit.push({
      id: 'cut',
      organizationId: 'org',
      domain: 'acme.com',
      status: 'done',
      score: 40,
      createdAt: day('2026-12-15'),
      report: {
        limit: 'time',
        pages: { total: 2, problem: 1, warning: 0, fine: 1 },
        issues: [],
      },
    });

    const { verdicts } = await service.get('org');

    expect(verdicts.site).toMatchObject({
      score: 80,
      missed: { kind: 'partial', date: at('2026-12-15'), reason: null },
    });
  });

  it('says nothing of a try older than the answer, or of the past 12 months', async () => {
    const { db, service } = setup();
    stored(db.data);
    failedCheck(db.data, day('2026-12-01'));
    failedLoad(db.data, day('2026-12-15'), true);
    failedAudit(db.data, day('2026-12-01'));

    const { verdicts } = await service.get('org');

    expect([
      'missed' in verdicts.ai,
      'missed' in verdicts.google,
      'missed' in verdicts.site,
    ]).toEqual([false, false, false]);
  });
});

describe('the Google answer with no numbers of the website', () => {
  // the weekly rank tracking and AI check, and no website followed
  const tracked = (data: Data) => {
    stored(data);
    data.seoWebsite.length = 0;
    data.seoSiteSnapshot.length = 0;
  };

  it('is read from the searches tracked', async () => {
    const { db, service } = setup();
    tracked(db.data);

    const { verdicts } = await service.get('org');

    expect(verdicts.google).toEqual({
      kind: 'tracked',
      weekly: true,
      market: 'gb',
      checked: 1,
      top10: 1,
      best: { keyword: 'social planner', position: 9 },
      date: day('2026-12-14').toISOString(),
    });
  });

  it('is read from the searches last checked by hand', async () => {
    const { db, service } = setup();
    tracked(db.data);
    db.data.seoRankTracker.length = 0;
    db.data.seoLookup.length = 0;
    rankLookup(db.data, 'hand', [['social planner', 14]], day('2026-12-14'));

    const { verdicts } = await service.get('org');

    expect(verdicts.google).toMatchObject({
      kind: 'tracked',
      weekly: false,
      checked: 1,
      top10: 0,
      best: { keyword: 'social planner', position: 14 },
    });
  });

  it('is not taken from a rank check that may be of another website', async () => {
    const { db, service } = setup();
    rankLookup(db.data, 'hand', [['social planner', 14]], day('2026-12-14'));

    const { verdicts, steps } = await service.get('org');

    expect(verdicts.google).toEqual({ kind: 'unchecked' });
    expect(steps.google).toMatchObject({ kind: 'load_website' });
  });

  it('is not nothing where a tracked search shows the website', async () => {
    const { db, service } = setup();
    tracked(db.data);
    db.data.seoLookup.push({
      id: 'empty',
      organizationId: 'org',
      kind: 'website',
      status: 'failed',
      input: JSON.stringify({ domain: 'acme.com', market: 'gb' }),
      error: NO_WEBSITE_NUMBERS,
      createdAt: day('2026-12-14'),
    });

    expect((await service.get('org')).verdicts.google).toMatchObject({
      kind: 'tracked',
    });
  });
});

describe('a website check that was cut short', () => {
  const fix = { key: 'fix_site:acme.com:title_missing' };
  const checkedSite = (
    data: Data,
    score: number | null,
    limit: string | null
  ) =>
    data.seoSiteAudit.push({
      id: 'cut',
      organizationId: 'org',
      domain: 'acme.com',
      status: 'done',
      score,
      createdAt: day('2026-12-20'),
      report: { limit, issues: [] },
    });

  it.each([
    ['a site too busy to be read', 90, 'busy'],
    ['the time running out', 90, 'time'],
    ['no page being read', null, null],
  ])('says nothing was fixed after %s', async (_, score, limit) => {
    const { db, service } = setup();
    stored(db.data);
    await service.markDone('org', fix);
    checkedSite(db.data, score, limit);
    jest.setSystemTime(new Date('2026-12-22T12:00:00Z'));

    const plan = await service.get('org');

    expect(plan.done[0].now).toBeNull();
    // and the whole check before it still stands behind the plan
    expect(plan.detail.audit?.issues).toHaveLength(1);
  });

  it('still advises what it found when no check read the whole site', async () => {
    const { db, service } = setup();
    stored(db.data);
    db.data.seoSiteAudit[0].report.limit = 'time';

    await service.markDone('org', fix);

    expect(db.data.seoPlanDone[0]).toMatchObject({
      value: null,
      valueAt: null,
    });
  });
});

describe('marking advice done', () => {
  const fell = { key: 'rank_fell:acme.com:gb:social planner' };

  it('keeps the number it had, and takes it out of the plan', async () => {
    const { db, service } = setup();
    stored(db.data);

    await service.markDone('org', fell);

    expect(db.data.seoPlanDone).toEqual([
      expect.objectContaining({
        organizationId: 'org',
        key: fell.key,
        metric: 'position',
        value: 9,
        valueAt: day('2026-12-14'),
        doneAt: new Date(NOW),
      }),
    ]);
    const plan = await service.get('org');
    expect(keys([...plan.next, ...plan.more])).not.toContain(fell.key);
    expect(plan.done).toEqual([
      expect.objectContaining({
        item: expect.objectContaining({
          kind: 'rank_fell',
          keyword: 'social planner',
          source: 'google',
        }),
        before: { value: 9, date: day('2026-12-14').toISOString() },
        // nothing was checked since
        now: null,
      }),
    ]);

    rankLookup(
      db.data,
      'later',
      [['social planner', 6]],
      day('2026-12-21'),
      'rank'
    );
    jest.setSystemTime(new Date('2026-12-22T12:00:00Z'));
    expect((await service.get('org')).done[0].now).toEqual({
      value: 6,
      date: day('2026-12-21').toISOString(),
    });
  });

  it('sets an AI score against a later one over the same questions', async () => {
    const { db, service } = setup();
    check(db.data, 'org', 'hand', {
      createdAt: day('2026-12-10'),
      questions: [
        ['Which tool?', false],
        ['Which app?', false],
        ['Which third?', true],
      ],
    });
    await service.markDone('org', { key: 'compare:buffer' });

    // the weekly check asks fewer of them
    db.data.seoTracker.push({
      id: 'ai',
      organizationId: 'org',
      deletedAt: null,
      brand: 'Acme',
      domain: 'acme.com',
      questions: ['Which tool?', 'Which app?'],
      engines: ['chatgpt'],
    });
    check(db.data, 'org', 'weekly', {
      trackerId: 'ai',
      createdAt: day('2026-12-21'),
      questions: [
        ['Which tool?', true],
        ['Which app?', false],
      ],
    });
    jest.setSystemTime(new Date('2026-12-22T12:00:00Z'));

    const [done] = (await service.get('org')).done;

    expect([done.before?.value, done.now?.value]).toEqual([0, 50]);
  });

  it('lists every one still hidden, however many', async () => {
    const { db, service } = setup();
    for (let index = 0; index < 60; index++) {
      db.data.seoPlanDone.push({
        id: `done-${index}`,
        organizationId: 'org',
        key: `answer:${index}`,
        action: JSON.stringify({
          kind: 'answer',
          brand: 'Acme',
          question: `${index}?`,
          instead: null,
        }),
        metric: null,
        value: null,
        valueAt: null,
        basis: null,
        doneAt: day('2026-12-14'),
      });
    }

    expect((await service.get('org')).done).toHaveLength(60);
  });

  it('keeps one row for a double press', async () => {
    const { db, service } = setup();
    stored(db.data);

    await Promise.all([
      service.markDone('org', fell),
      service.markDone('org', fell),
    ]);

    expect(db.data.seoPlanDone).toHaveLength(1);
  });

  it('takes only advice the workspace was given', async () => {
    const { db, service } = setup();
    stored(db.data);

    await expect(service.markDone('other', fell)).rejects.toMatchObject({
      status: 404,
      message: 'This is no longer in your plan.',
    });
    expect(db.data.seoPlanDone).toEqual([]);
  });

  it('can be undone, by its own workspace only', async () => {
    const { db, service } = setup();
    stored(db.data);
    await service.markDone('org', fell);
    const [{ id }] = db.data.seoPlanDone;

    await service.undo('other', id);
    expect(db.data.seoPlanDone).toHaveLength(1);

    await service.undo('org', id);
    expect(db.data.seoPlanDone).toEqual([]);
    expect(keys((await service.get('org')).next)).toContain(fell.key);
  });
});
