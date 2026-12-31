import 'reflect-metadata';
import { BrandMatch } from './seo.matching';
import {
  PlanEvidence,
  planCandidates,
  planDetail,
  planResults,
  pickPlan,
  planVerdicts,
  VerdictEvidence,
} from './seo.plan';
import { rankRows } from './seo.summary';
import type { SeoRank } from '@post0/nestjs-libraries/dtos/seo/seo.dto';

const NOW = new Date('2026-12-15T12:00:00Z');
const day = (value: string) => new Date(`${value}T09:00:00Z`);

const brand = (name: string, mentioned: boolean, own = false): BrandMatch => ({
  name,
  own,
  mentioned,
  cited: false,
  first: null,
});
const answer = (
  question: string,
  named: string[],
  {
    own = false,
    others = [] as string[] | null,
    status = 'answered',
    engine = 'chatgpt',
  } = {}
) => ({
  question,
  engine,
  status,
  brands: [
    brand('Acme', own, true),
    brand('Buffer', named.includes('Buffer')),
    brand('Later', named.includes('Later')),
  ],
  others,
});

const ranked = (keyword: string, position: number): SeoRank => ({
  keyword,
  status: 'ranked',
  position,
  url: `https://acme.com/${position}`,
  title: keyword,
  top: [],
});
const missing = (keyword: string, unread?: number): SeoRank => ({
  keyword,
  status: 'not_ranked',
  top: [],
  ...(unread ? { unread } : {}),
});
const failed = (keyword: string): SeoRank => ({
  keyword,
  status: 'failed',
  top: [],
});
const runs = (keywords: string[], ...checks: [string, SeoRank[]][]) =>
  rankRows(
    keywords,
    checks.map(([date, ranks]) => ({ date: day(date), ranks }))
  );

const search = (keyword: string, position: number, volume: number) => ({
  keyword,
  position,
  volume,
});

const nothing: PlanEvidence = {
  ai: { tracking: false, run: null },
  ranks: {
    tracking: false,
    rows: [],
    domain: null,
    market: null,
    checkedAt: null,
  },
  website: null,
  audit: null,
  wholeAudits: [],
  auditRunning: false,
  volumes: new Map(),
};

const run = (answers: ReturnType<typeof answer>[]) => ({
  checkId: 'check-1',
  brand: 'Acme',
  date: day('2026-12-14'),
  answers,
});

function siteCheck() {
  return {
    domain: 'acme.com',
    date: day('2026-12-12'),
    issues: [
      { kind: 'description_missing' as const, pages: pages(8) },
      { kind: 'title_missing' as const, pages: pages(2) },
      { kind: 'busy' as const, pages: pages(20) },
      { kind: 'sitemap_none' as const, pages: [] },
    ],
  };
}

const full: PlanEvidence = {
  ai: {
    tracking: true,
    run: run([
      answer('Which tool schedules reels?', ['Buffer', 'Later']),
      answer('Which app is cheapest?', ['Buffer']),
      answer('Which app plans a week?', ['Buffer'], { own: true }),
    ]),
  },
  ranks: {
    tracking: true,
    domain: 'acme.com',
    market: 'gb',
    checkedAt: day('2026-12-14'),
    rows: runs(
      ['social planner', 'post scheduler', 'social media'],
      [
        '2026-12-07',
        [
          ranked('social planner', 4),
          ranked('post scheduler', 14),
          missing('social media'),
        ],
      ],
      [
        '2026-12-14',
        [
          ranked('social planner', 9),
          ranked('post scheduler', 14),
          missing('social media'),
        ],
      ]
    ),
  },
  website: {
    domain: 'acme.com',
    market: 'gb',
    listedAt: day('2026-12-13'),
    searches: [
      search('reels planner', 12, 90),
      search('schedule tiktok', 24, 480),
      search('post scheduler', 14, 300),
      search('old news', 44, 9000),
    ],
  },
  audit: siteCheck(),
  wholeAudits: [siteCheck()],
  auditRunning: false,
  volumes: new Map([['gb:social media', 90500]]),
};

function pages(count: number) {
  return Array.from({ length: count }, (_, n) => ({
    url: `https://acme.com/${n}`,
  }));
}

const kinds = (items: { kind: string }[]) => items.map((p) => p.kind);
const keys = (items: { key: string }[]) => items.map((p) => p.key);

describe('what the plan advises', () => {
  it('quotes the rival, the questions, the searches and the pages it found', () => {
    expect(planCandidates(full, NOW)).toEqual([
      {
        key: 'compare:buffer',
        source: 'ai',
        kind: 'compare',
        brand: 'Acme',
        rival: 'Buffer',
        rivalCount: 3,
        ownCount: 1,
        answered: 3,
      },
      {
        key: 'rank_fell:acme.com:gb:social planner',
        source: 'google',
        kind: 'rank_fell',
        keyword: 'social planner',
        domain: 'acme.com',
        market: 'gb',
        previous: 4,
        position: 9,
        checkedAt: day('2026-12-14').toISOString(),
      },
      {
        key: 'page_two:acme.com:gb:schedule tiktok',
        source: 'google',
        kind: 'page_two',
        keyword: 'schedule tiktok',
        domain: 'acme.com',
        market: 'gb',
        position: 24,
        volume: 480,
        listedAt: day('2026-12-13').toISOString(),
        mostSearched: true,
      },
      expect.objectContaining({ keyword: 'reels planner', volume: 90 }),
      {
        key: 'fix_site:acme.com:title_missing',
        source: 'site',
        kind: 'fix_site',
        issue: 'title_missing',
        severity: 'problem',
        domain: 'acme.com',
        pages: 2,
        checkedAt: day('2026-12-12').toISOString(),
      },
      // the rank check saw it too, so its word is the one passed on
      expect.objectContaining({
        kind: 'rank_low',
        keyword: 'post scheduler',
        position: 14,
      }),
      {
        key: 'answer:Which tool schedules reels?',
        source: 'ai',
        kind: 'answer',
        brand: 'Acme',
        question: 'Which tool schedules reels?',
        instead: ['Buffer', 'Later'],
      },
      expect.objectContaining({ question: 'Which app is cheapest?' }),
      expect.objectContaining({ issue: 'description_missing', pages: 8 }),
      expect.objectContaining({ issue: 'sitemap_none', pages: 0 }),
      {
        key: 'easier:acme.com:gb:social media',
        source: 'google',
        kind: 'easier',
        keyword: 'social media',
        domain: 'acme.com',
        market: 'gb',
        volume: 90500,
        checkedAt: day('2026-12-14').toISOString(),
      },
    ]);
  });

  it('gives a new workspace the things to set up', () => {
    expect(keys(planCandidates(nothing, NOW))).toEqual([
      'start_ai',
      'load_website',
      'start_ranks',
      'start_audit',
    ]);
  });

  it('does not advise a website check while one is running', () => {
    expect(
      kinds(planCandidates({ ...nothing, auditRunning: true }))
    ).not.toContain('start_audit');
  });

  it('starts the weekly AI check from the last check when there is one', () => {
    const [first] = planCandidates({
      ...nothing,
      ai: { tracking: false, run: run([]) },
    });

    expect(first).toEqual({
      key: 'start_ai',
      source: 'ai',
      kind: 'start_ai',
      checkId: 'check-1',
    });
  });

  it.each([
    [
      'is named about as often',
      [
        answer('a?', ['Buffer'], { own: true }),
        answer('b?', ['Buffer'], { own: true }),
        answer('c?', ['Buffer']),
      ],
    ],
    ['is in one answer only', [answer('a?', ['Buffer'])]],
    [
      'is named only by answers that were not read',
      [
        answer('a?', ['Buffer'], { status: 'failed' }),
        answer('b?', ['Buffer'], { status: 'failed' }),
      ],
    ],
  ])('compares with no rival that %s', (_, answers) => {
    expect(
      kinds(
        planCandidates({ ...full, ai: { tracking: true, run: run(answers) } })
      )
    ).not.toContain('compare');
  });

  it('does not say AI named nobody when that could not be told', () => {
    const found = planCandidates({
      ...nothing,
      ai: {
        tracking: true,
        run: run([answer('a?', [], { others: null })]),
      },
    });

    expect(found[0]).toMatchObject({ kind: 'answer', instead: null });
  });

  it('claims nothing about a keyword it could not check', () => {
    const rows = runs(
      ['social planner', 'social media'],
      ['2026-12-07', [ranked('social planner', 4), missing('social media')]],
      ['2026-12-14', [missing('social planner', 2), missing('social media', 1)]]
    );

    expect(
      planCandidates({
        ...full,
        ai: nothing.ai,
        website: null,
        audit: null,
        ranks: { ...full.ranks, rows },
      })
        .filter((p) => p.source === 'google')
        .map((p) => p.kind)
    ).toEqual(['load_website']);
  });

  const listed = (rank: SeoRank, market = 'gb') =>
    keys(
      planCandidates({
        ...full,
        ranks: {
          ...full.ranks,
          market: market as 'gb',
          rows: runs([rank.keyword], ['2026-12-14', [rank]]),
        },
      })
    ).filter((p) => p.startsWith('page_two'));

  it.each([
    ['in the top 10', ranked('reels planner', 5)],
    ['further down', ranked('reels planner', 22)],
    ['outside the top 30', missing('reels planner')],
  ])('quotes no listed position of a keyword it found %s', (_, rank) => {
    expect(listed(rank)).not.toContain('page_two:acme.com:gb:reels planner');
  });

  it.each([
    ['could not be checked', failed('reels planner'), 'gb'],
    ['could not all be read', missing('reels planner', 2), 'gb'],
    ['was checked in another country', ranked('reels planner', 5), 'us'],
  ])('keeps the listed position of a keyword that %s', (_, rank, market) => {
    expect(listed(rank, market)).toContain(
      'page_two:acme.com:gb:reels planner'
    );
  });

  it('calls it a fall from 3 places or off page 1, page 1 first', () => {
    const keywords = ['slipped', 'sank', 'left page 1', 'wobbled'];
    const rows = runs(
      keywords,
      [
        '2026-12-07',
        [
          ranked('slipped', 2),
          ranked('sank', 12),
          ranked('left page 1', 10),
          ranked('wobbled', 15),
        ],
      ],
      [
        '2026-12-14',
        [
          ranked('slipped', 3),
          ranked('sank', 25),
          ranked('left page 1', 11),
          ranked('wobbled', 17),
        ],
      ]
    );

    expect(
      planCandidates({ ...full, ranks: { ...full.ranks, rows } }, NOW).flatMap(
        (p) => (p.kind === 'rank_fell' ? [p.keyword] : [])
      )
    ).toEqual(['left page 1', 'sank']);
  });

  it('asks for easier keywords only with a stored number of searches', () => {
    expect(
      kinds(planCandidates({ ...full, volumes: new Map() }))
    ).not.toContain('easier');
  });
});

describe('what the plan reads it from', () => {
  // more than 5 weeks before now
  const old = day('2026-11-01');
  const advised = (patch: Partial<PlanEvidence>) =>
    kinds(planCandidates({ ...full, ...patch }, NOW));

  it.each([
    [
      'an AI check',
      { ai: { tracking: true, run: { ...full.ai.run!, date: old } } },
      ['compare', 'answer'],
    ],
    [
      'a rank check',
      { ranks: { ...full.ranks, checkedAt: old } },
      ['rank_fell', 'rank_low', 'easier'],
    ],
    [
      'a list of searches',
      { website: { ...full.website!, listedAt: old } },
      ['page_two'],
    ],
    ['a site check', { audit: { ...siteCheck(), date: old } }, ['fix_site']],
  ])('gives no advice from %s older than 5 weeks', (_, patch, gone) => {
    const found = advised(patch);

    expect(found.filter((kind) => gone.includes(kind))).toEqual([]);
  });

  it('still starts the weekly AI check from an old one', () => {
    const [first] = planCandidates(
      {
        ...nothing,
        ai: { tracking: false, run: { ...run([]), date: old } },
      },
      NOW
    );

    expect(first).toMatchObject({ kind: 'start_ai', checkId: 'check-1' });
  });

  it('puts a website hidden from Google on every page first', () => {
    const audit = {
      ...siteCheck(),
      total: 2,
      issues: [
        { kind: 'title_missing' as const, pages: pages(1) },
        { kind: 'noindex' as const, pages: pages(2) },
      ],
    };

    expect(
      planCandidates({ ...nothing, audit }, NOW).filter(
        (p) => p.kind === 'fix_site'
      )[0]
    ).toMatchObject({ issue: 'noindex', severity: 'problem' });
  });

  // the card names the search nearest page 1, the step the most searched one
  it('says which search is the most searched one close to page 1', () => {
    const picked = planCandidates(full, NOW).filter(
      (p) => p.kind === 'page_two'
    );

    // a tracked keyword has no advice from the list
    expect(picked.map((p) => [p.keyword, p.mostSearched])).toEqual([
      ['schedule tiktok', true],
      ['reels planner', false],
    ]);
  });

  it('advises no search in a place the newer counts say is empty', () => {
    const website = {
      ...full.website!,
      listedAt: day('2026-12-10'),
      measuredAt: day('2026-12-13'),
      numbers: {
        keywords: 3,
        top3: 0,
        from4To10: 0,
        from11To20: 0,
        from21To100: 3,
        measuredAt: day('2026-12-13'),
      },
    };
    const found = planCandidates({ ...full, website }, NOW);

    expect(
      found.filter((p) => p.kind === 'page_two').map((p) => p.keyword)
    ).toEqual(['schedule tiktok']);
    expect(
      planDetail({ ...full, website }).searches!.rows.map((p) => p.keyword)
    ).toEqual(['schedule tiktok', 'old news']);
  });

  const byHand = (domain: string) => ({
    ranks: { ...full.ranks, tracking: false, domain },
  });

  it('advises nothing from a rank check run by hand for another website', () => {
    const found = advised(byHand('rival.example'));

    expect(found).not.toContain('rank_fell');
    expect(found).not.toContain('rank_low');
    expect(found).not.toContain('easier');
  });

  it('reads one run by hand for the website followed, www or not', () => {
    expect(advised(byHand('www.acme.com'))).toContain('rank_fell');
  });

  // a load of the website followed that counted no search at all
  const nothingFound = (measuredAt = day('2026-12-13')): PlanEvidence => ({
    ...full,
    ranks: { ...full.ranks, rows: [] },
    website: {
      ...full.website!,
      searches: [],
      measuredAt,
      numbers: {
        keywords: 0,
        top3: 0,
        from4To10: 0,
        from11To20: 0,
        from21To100: 0,
        measuredAt,
      },
    },
  });

  it('suggests another country where a load found no search', () => {
    expect(planCandidates(nothingFound(), NOW)).toContainEqual({
      key: 'other_country:acme.com:gb',
      source: 'google',
      kind: 'other_country',
      domain: 'acme.com',
      market: 'gb',
    });
  });

  it('suggests no other country where a tracked search shows the website', () => {
    const evidence = { ...nothingFound(), ranks: full.ranks };

    expect(advised(evidence)).not.toContain('other_country');
  });

  it('suggests no other country from an old load', () => {
    const found = advised(nothingFound(day('2026-10-01')));

    expect(found).toContain('update_website');
    expect(found).not.toContain('other_country');
  });
});

describe('what the plan shows first', () => {
  it('takes the best of each source before a second one of any', () => {
    const { next, more } = pickPlan(planCandidates(full, NOW), [], NOW);

    expect(keys(next)).toEqual([
      'compare:buffer',
      'rank_fell:acme.com:gb:social planner',
      'fix_site:acme.com:title_missing',
    ]);
    expect(more).toHaveLength(5);
    expect(more[0]).toMatchObject({ keyword: 'schedule tiktok' });
  });

  it('fills the places of a source with nothing to say', () => {
    const { next, more } = pickPlan(planCandidates(nothing, NOW), [], NOW);

    // one for each source, then the next best
    expect(keys(next)).toEqual(['start_ai', 'load_website', 'start_audit']);
    expect(keys(more)).toEqual(['start_ranks']);
  });

  const marked = (key: string, action: object, doneAt: string) => ({
    id: key,
    key,
    action: JSON.stringify(action),
    metric: null,
    value: null,
    valueAt: null,
    basis: null,
    doneAt: day(doneAt),
  });

  it('leaves out what was marked done in the last 4 weeks, and the same search', () => {
    const { next, more } = pickPlan(
      planCandidates(full, NOW),
      [
        marked('compare:buffer', { kind: 'compare' }, '2026-12-01'),
        marked(
          'page_two:acme.com:gb:social planner',
          {
            kind: 'page_two',
            keyword: 'social planner',
            domain: 'acme.com',
            market: 'gb',
          },
          '2026-12-01'
        ),
        marked(
          'fix_site:acme.com:title_missing',
          { kind: 'fix_site' },
          '2026-11-01'
        ),
      ],
      NOW
    );
    const shown = keys([...next, ...more]);

    expect(shown).not.toContain('compare:buffer');
    expect(shown).not.toContain('rank_fell:acme.com:gb:social planner');
    expect(shown).toContain('fix_site:acme.com:title_missing');
  });
});

describe('one search in two countries', () => {
  it('keeps advice about it in one when it was done in the other', () => {
    const done = {
      id: 'us',
      key: 'rank_fell:acme.com:us:social planner',
      action: JSON.stringify({
        kind: 'rank_fell',
        keyword: 'social planner',
        domain: 'acme.com',
        market: 'us',
      }),
      metric: null,
      value: null,
      valueAt: null,
      basis: null,
      doneAt: day('2026-12-10'),
    };

    const { next, more } = pickPlan(planCandidates(full, NOW), [done], NOW);

    expect(keys([...next, ...more])).toContain(
      'rank_fell:acme.com:gb:social planner'
    );
  });
});

describe('how the work marked done went', () => {
  const stored = (
    action: { kind: string } & Record<string, unknown>,
    metric: string | null,
    value: number | null,
    valueAt: string | null,
    doneAt = '2026-12-08'
  ) => ({
    id: action.kind,
    key: action.kind,
    action: JSON.stringify(action),
    metric,
    value,
    valueAt: valueAt ? day(valueAt) : null,
    basis: null,
    doneAt: day(doneAt),
  });

  it('compares the number then with one measured since', () => {
    const results = planResults(
      [
        stored(
          { kind: 'compare', rival: 'Buffer' },
          'ai_score',
          20,
          '2026-12-07'
        ),
        stored(
          {
            kind: 'rank_fell',
            keyword: 'social planner',
            domain: 'acme.com',
            market: 'gb',
          },
          'position',
          4,
          '2026-12-07'
        ),
        stored(
          {
            kind: 'page_two',
            keyword: 'schedule tiktok',
            domain: 'acme.com',
            market: 'gb',
          },
          'position',
          31,
          '2026-12-07'
        ),
        stored(
          {
            kind: 'fix_site',
            issue: 'title_missing',
            domain: 'acme.com',
            pages: 6,
          },
          'pages',
          6,
          '2026-12-01'
        ),
      ],
      full,
      NOW
    );

    expect(
      results.map((p) => [p.metric, p.before?.value, p.now?.value])
    ).toEqual([
      ['ai_score', 20, 33],
      ['position', 4, 9],
      ['position', 31, 24],
      ['pages', 6, 2],
    ]);
  });

  const pageTwo = (keyword: string, domain = 'acme.com') => ({
    kind: 'page_two',
    keyword,
    domain,
    market: 'gb',
  });
  const onGoogle = (kind: string, keyword: string, domain = 'acme.com') => ({
    kind,
    keyword,
    domain,
    market: 'gb',
  });

  it('says nothing new until something newer was measured', () => {
    const results = planResults(
      [
        stored({ kind: 'compare' }, 'ai_score', 33, '2026-12-14', '2026-12-14'),
        // the list it is missing from is the one it was marked against
        stored(pageTwo('gone since'), 'position', 18, '2026-12-13'),
        stored({ kind: 'load_website' }, null, null, null),
      ],
      full,
      NOW
    );

    expect(results.map((p) => [p.now, p.unmeasured])).toEqual([
      [null, null],
      [null, null],
      [null, null],
    ]);
  });

  // an AI score marked done, with the answers it was made of
  const scored = (
    brandName: string,
    answers: ReturnType<typeof answer>[],
    valueAt = '2026-12-07'
  ) => ({
    ...stored(
      { kind: 'compare', brand: brandName, rival: 'Buffer' },
      'ai_score',
      50,
      valueAt
    ),
    basis: JSON.stringify({ brand: brandName, answers }),
  });
  const after = (answers: ReturnType<typeof answer>[]) => ({
    ...full,
    ai: { tracking: true, run: run(answers) },
  });

  it('scores before and after over the questions both checks asked', () => {
    const [result] = planResults(
      [
        scored('Acme', [
          answer('Which tool schedules reels?', [], { own: true }),
          answer('Which app plans a week?', [], { own: true }),
          // not asked since, or not of this assistant
          answer('Which tool is old?', []),
          answer('Which tool schedules reels?', [], { engine: 'gemini' }),
        ]),
      ],
      full,
      NOW
    );

    expect([result.before?.value, result.now?.value]).toEqual([100, 50]);
  });

  it.each([
    [
      'another brand',
      scored('Acme Labs', [answer('Which tool schedules reels?', [])]),
    ],
    [
      'none of the same questions',
      scored('Acme', [answer('Which tool is old?', [])]),
    ],
  ])('compares no AI score across %s', (_, done) => {
    const [result] = planResults([done], full, NOW);

    expect([result.now, result.unmeasured]).toEqual([null, 'changed']);
  });

  it('calls it too early while no newer answer to those questions came', () => {
    const asked = [answer('a?', [], { own: true })];

    const results = planResults(
      [
        scored('Acme', asked),
        // the check it was marked against, under a brand since renamed
        scored('Acme Labs', asked, '2026-12-14'),
      ],
      after([answer('a?', [], { status: 'failed' }), answer('b?', [])]),
      NOW
    );

    expect(results.map((p) => [p.now, p.unmeasured])).toEqual([
      [null, null],
      [null, null],
    ]);
  });

  it('reads the last rank check that could tell, past one that could not', () => {
    const rows = runs(
      ['social planner', 'post scheduler'],
      [
        '2026-12-01',
        [ranked('social planner', 4), ranked('post scheduler', 20)],
      ],
      [
        '2026-12-07',
        [ranked('social planner', 9), ranked('post scheduler', 18)],
      ],
      ['2026-12-14', [failed('social planner'), missing('post scheduler', 1)]]
    );

    const results = planResults(
      [
        stored(
          onGoogle('rank_fell', 'social planner'),
          'position',
          4,
          '2026-12-01',
          '2026-12-02'
        ),
        stored(
          onGoogle('rank_low', 'post scheduler'),
          'position',
          20,
          '2026-12-01',
          '2026-12-02'
        ),
      ],
      { ...full, ranks: { ...full.ranks, rows } },
      NOW
    );

    expect(results.map((p) => p.now)).toEqual([
      { value: 9, date: day('2026-12-07').toISOString() },
      { value: 18, date: day('2026-12-07').toISOString() },
    ]);
  });

  it('says a search is missing from a newer list, not that it is too early', () => {
    const [result] = planResults(
      [stored(pageTwo('gone since'), 'position', 18, '2026-12-01')],
      full,
      NOW
    );

    expect([result.now, result.unmeasured]).toEqual([null, 'unlisted']);
  });

  it.each([
    ['a keyword taken off the tracker', onGoogle('rank_low', 'dropped')],
    [
      'a keyword of a website tracked before',
      onGoogle('rank_fell', 'social planner', 'old.example'),
    ],
    [
      'a search of a website followed before',
      pageTwo('schedule tiktok', 'old.example'),
    ],
    [
      'a position in another country',
      { ...onGoogle('rank_low', 'social planner'), market: 'us' },
    ],
  ])('says %s is not tracked now', (_, action) => {
    const [result] = planResults(
      [stored(action, 'position', 18, '2026-12-01')],
      full,
      NOW
    );

    expect([result.now, result.unmeasured]).toEqual([null, 'untracked']);
  });

  it('says a keyword is not in the latest rank check run by hand', () => {
    const [result] = planResults(
      [stored(onGoogle('rank_low', 'dropped'), 'position', 18, '2026-12-01')],
      { ...full, ranks: { ...full.ranks, tracking: false } },
      NOW
    );

    expect([result.now, result.unmeasured]).toEqual([null, 'unchecked']);
  });

  it('counts a problem the newer website check no longer finds as 0 pages', () => {
    const [fixed] = planResults(
      [
        stored(
          {
            kind: 'fix_site',
            issue: 'heading_missing',
            domain: 'acme.com',
            pages: 3,
          },
          'pages',
          3,
          '2026-12-01'
        ),
      ],
      full,
      NOW
    );

    expect(fixed.now?.value).toBe(0);
  });

  const missing3 = stored(
    {
      kind: 'fix_site',
      issue: 'heading_missing',
      domain: 'acme.com',
      pages: 3,
    },
    'pages',
    3,
    '2026-12-01'
  );

  it('takes no page count from a check that did not read the whole site', () => {
    // the newest check found nothing, but it was cut short
    const [result] = planResults(
      [missing3],
      {
        ...full,
        audit: { domain: 'acme.com', date: day('2026-12-14'), issues: [] },
        wholeAudits: [],
      },
      NOW
    );

    expect([result.now, result.unmeasured]).toEqual([null, null]);
  });

  it('reads a website with and without www as one', () => {
    const www = stored(
      {
        kind: 'fix_site',
        issue: 'title_missing',
        domain: 'www.acme.com',
        pages: 6,
      },
      'pages',
      6,
      '2026-12-01'
    );

    const [result] = planResults([www], full, NOW);

    expect(result.now?.value).toBe(2);
    expect(
      keys(
        planCandidates({
          ...full,
          audit: { ...siteCheck(), domain: 'www.acme.com' },
        })
      )
    ).toContain('fix_site:acme.com:title_missing');
  });

  const marked = (date: string) =>
    stored({ kind: 'load_website' }, null, null, null, date);

  it('lists all that still keeps advice out of the plan', () => {
    const recent = Array.from({ length: 7 }, (_, n) =>
      marked(`2026-12-0${7 - n}`)
    );

    expect(planResults(recent, full, NOW)).toHaveLength(7);
  });

  it('fills up to 5 from the past 8 weeks, and keeps no older ones', () => {
    const done = [
      '2026-12-07',
      '2026-12-06',
      '2026-12-05',
      // more than 4 weeks ago, so advice can be given again
      '2026-11-10',
      '2026-11-09',
      '2026-11-08',
      '2026-11-07',
    ].map(marked);

    expect(planResults(done, full, NOW)).toHaveLength(5);
    expect(planResults([marked('2026-10-01')], full, NOW)).toEqual([]);
  });
});

describe('what stands behind the plan', () => {
  it('lists the questions, keywords, searches and problems stored', () => {
    const detail = planDetail(full);

    expect(detail.ai?.questions).toEqual([
      {
        question: 'Which tool schedules reels?',
        named: 0,
        answered: 1,
        rivals: ['Buffer', 'Later'],
      },
      {
        question: 'Which app is cheapest?',
        named: 0,
        answered: 1,
        rivals: ['Buffer'],
      },
      {
        question: 'Which app plans a week?',
        named: 1,
        answered: 1,
        rivals: ['Buffer'],
      },
    ]);
    expect(detail.ranks?.keywords).toEqual([
      { keyword: 'social planner', status: 'ranked', position: 9 },
      { keyword: 'post scheduler', status: 'ranked', position: 14 },
      { keyword: 'social media', status: 'not_ranked', position: null },
    ]);
    // those just off page 1, the nearest first
    expect(detail.searches?.rows.map((p) => p.position)).toEqual([
      12, 14, 24, 44,
    ]);
    expect(detail.audit?.issues).toEqual([
      { issue: 'title_missing', severity: 'problem', pages: 2 },
      { issue: 'description_missing', severity: 'warning', pages: 8 },
      { issue: 'sitemap_none', severity: 'warning', pages: 0 },
    ]);
  });

  it('has no part for what was never asked', () => {
    expect(planDetail(nothing)).toEqual({
      ai: null,
      ranks: null,
      searches: null,
      audit: null,
    });
  });
});

describe('the three answers', () => {
  const seen: VerdictEvidence = {
    domain: 'acme.com',
    started: true,
    asking: null,
    loading: false,
    auditing: false,
    run: null,
    website: null,
    audit: null,
    cut: null,
    failed: {},
  };
  const verdicts = (patch: Partial<VerdictEvidence>) =>
    planVerdicts({ ...seen, ...patch }, NOW);
  // more than 5 weeks before now
  const old = day('2026-11-01');

  it('has nothing to say before anything was checked', () => {
    expect(verdicts({ domain: null, started: false })).toEqual({
      domain: null,
      started: false,
      ai: { kind: 'unchecked' },
      google: { kind: 'unchecked' },
      site: { kind: 'unchecked' },
    });
  });

  describe('does AI recommend you', () => {
    // one answer for each, naming the website's brand or only a rival
    const heard = (...own: boolean[]) =>
      run(
        own.map((named, index) =>
          answer(`Question ${index}?`, ['Buffer'], { own: named })
        )
      );

    it('is still checking while a check runs, whatever came before', () => {
      expect(
        verdicts({ asking: 'check-2', run: heard(true, true) }).ai
      ).toEqual({ kind: 'checking', checkId: 'check-2' });
    });

    it('says who was named most and how many questions were asked', () => {
      const asked = run([
        answer('Which tool?', ['Buffer']),
        answer('Which tool?', ['Buffer', 'Later'], { engine: 'gemini' }),
        answer('Which app?', ['Later', 'Buffer']),
        answer('Which app?', [], { status: 'failed', engine: 'gemini' }),
      ]);

      expect(verdicts({ run: asked }).ai).toEqual({
        kind: 'not_yet',
        brand: 'Acme',
        named: 0,
        answered: 3,
        questions: 2,
        rival: { name: 'Buffer', count: 3 },
        date: day('2026-12-14').toISOString(),
      });
    });

    it.each([
      ['sometimes', [true, false, false]],
      ['yes', [true, false]],
      ['yes', [true, true, false]],
      ['not_yet', [false]],
    ] as const)('reads %s from %j', (kind, own) => {
      expect(verdicts({ run: heard(...own) }).ai).toMatchObject({
        kind,
        named: own.filter(Boolean).length,
        answered: own.length,
      });
    });

    it('names no rival when none was named', () => {
      const quiet = run([answer('Which tool?', [])]);

      expect(verdicts({ run: quiet }).ai).toMatchObject({ rival: null });
    });

    it.each([
      ['unchecked', 'no check', null],
      [
        'unanswered',
        'a check with no answer',
        run([answer('Which tool?', [], { status: 'no_answer' })]),
      ],
      [
        'stale',
        'a check older than 5 weeks',
        { ...heard(true), date: old },
      ],
    ])('is %s after %s', (kind, _, stored) => {
      expect(verdicts({ run: stored }).ai).toMatchObject({ kind });
    });
  });

  describe('does Google show you', () => {
    const website = (
      numbers: Partial<
        NonNullable<NonNullable<VerdictEvidence['website']>['numbers']>
      >,
      searches = [] as ReturnType<typeof search>[],
      listedAt = day('2026-12-13')
    ): VerdictEvidence['website'] => ({
      market: 'gb',
      numbers: {
        keywords: 66,
        top3: 0,
        from4To10: 0,
        from11To20: 0,
        from21To100: 66,
        measuredAt: day('2026-12-13'),
        ...numbers,
      },
      listedAt,
      searches,
    });
    const google = (patch: Partial<VerdictEvidence>) => verdicts(patch).google;
    const stated = {
      market: 'gb',
      searches: 66,
      date: day('2026-12-13').toISOString(),
    };

    it('is not checked before the numbers, and checking while they load', () => {
      expect(google({})).toEqual({ kind: 'unchecked' });
      expect(google({ loading: true })).toEqual({ kind: 'checking' });
    });

    it('keeps showing the numbers it has while newer ones load', () => {
      expect(
        google({ loading: true, website: website({ top3: 2 }) })
      ).toMatchObject({ kind: 'page_one' });
    });

    it('does not answer from numbers older than 5 weeks', () => {
      expect(
        google({ website: website({ measuredAt: old }, [], old) })
      ).toEqual({ kind: 'stale', date: old.toISOString(), market: 'gb' });
    });

    it('says not yet when Google shows the website for nothing', () => {
      expect(
        google({
          website: website({ keywords: 0, from21To100: 0 }),
        })
      ).toEqual({ kind: 'not_yet', ...stated, searches: 0 });
    });

    it('counts the searches on page 1', () => {
      expect(google({ website: website({ top3: 1, from4To10: 4 }) })).toEqual({
        kind: 'page_one',
        ...stated,
        top10: 5,
      });
    });

    it('gives the page of the closest search', () => {
      const list = [
        search('longer shorts', 29, 170),
        search('reels planner', 44, 900),
      ];

      expect(google({ website: website({}, list) })).toEqual({
        kind: 'page',
        ...stated,
        page: 3,
        closest: { keyword: 'longer shorts', position: 29, volume: 170 },
      });
    });

    it('dates the answer by the older of the numbers and the list', () => {
      const listed = website(
        {},
        [search('longer shorts', 29, 170)],
        day('2026-12-01')
      );

      expect(google({ website: listed })).toMatchObject({
        date: day('2026-12-01').toISOString(),
      });
    });

    it('says page 2 from the counts, and names no search past it', () => {
      const list = [search('longer shorts', 29, 170)];

      expect(google({ website: website({ from11To20: 3 }, list) })).toEqual({
        kind: 'page',
        ...stated,
        page: 2,
        closest: null,
      });
    });

    // a load whose list failed keeps the older one
    it('does not let a list from before the counts put a search on page 1', () => {
      const list = [
        search('reels planner', 8, 900),
        search('longer shorts', 29, 170),
      ];

      expect(google({ website: website({ from11To20: 3 }, list) })).toEqual({
        kind: 'page',
        ...stated,
        page: 2,
        closest: null,
      });
    });

    // a load whose list failed keeps the older one
    it('names no search in a place the newer counts say is empty', () => {
      const list = [
        search('reels planner', 15, 900),
        search('longer shorts', 29, 170),
      ];
      const older = website({ from11To20: 0 }, list, day('2026-12-10'));

      expect(google({ website: older })).toEqual({
        kind: 'page',
        ...stated,
        date: day('2026-12-10').toISOString(),
        page: 3,
        closest: list[1],
      });
    });

    it('reads page 1 from the list when the counts are not known', () => {
      const unknown = website({ top3: null, from4To10: null }, [
        search('reels planner', 8, 900),
      ]);

      expect(google({ website: unknown })).toEqual({
        kind: 'page_one',
        ...stated,
        top10: 1,
      });
    });

    it('invents no page when only the counts past page 2 are known', () => {
      expect(google({ website: website({}) })).toEqual({
        kind: 'beyond',
        ...stated,
      });
    });

    it('leaves a list older than 5 weeks out', () => {
      const listed = website({}, [search('longer shorts', 29, 170)], old);

      expect(google({ website: listed })).toEqual({
        kind: 'beyond',
        ...stated,
      });
    });

    it('says only that it is shown when the places are not known', () => {
      const unknown = website({
        top3: null,
        from4To10: null,
        from11To20: null,
        from21To100: null,
      });

      expect(google({ website: unknown })).toEqual({
        kind: 'shown',
        ...stated,
      });
    });
  });

  describe('is your website healthy', () => {
    const counts = { total: 50, problem: 3, warning: 4, fine: 43 };
    const checked = (
      score: number | null,
      patch: Partial<NonNullable<VerdictEvidence['audit']>> = {}
    ): VerdictEvidence['audit'] => ({
      ...siteCheck(),
      score,
      pages: counts,
      whole: true,
      ...patch,
    });
    const site = (patch: Partial<VerdictEvidence>) => verdicts(patch).site;
    const date = day('2026-12-12').toISOString();

    // the bands of Site check
    it.each([
      ['yes', 92],
      ['yes', 90],
      ['mostly', 89],
      ['mostly', 70],
      ['weak', 69],
      ['weak', 50],
      ['no', 49],
      ['no', 0],
    ])('says %s for %i of 100', (kind, score) => {
      expect(site({ audit: checked(score) })).toEqual({
        kind,
        score,
        pages: counts,
        limited: false,
        // the check found no sitemap, which is no page's fault
        wholeSite: true,
        date,
      });
    });

    const at = (count: number) =>
      Array.from({ length: count }, (_, n) => ({ url: `https://acme.com/${n}` }));
    const read = (total: number, warning = total) => ({
      pages: { total, problem: 0, warning, fine: total - warning },
    });

    it('never says yes for a website hidden from Google on every page read', () => {
      const audit = checked(90, {
        ...read(4),
        issues: [{ kind: 'noindex', pages: at(4) }],
      });

      expect(site({ audit })).toMatchObject({ kind: 'hidden', score: 90 });
    });

    it('still says yes when only some pages are hidden', () => {
      const audit = checked(95, {
        ...read(4, 1),
        issues: [{ kind: 'noindex', pages: at(1) }],
      });

      expect(site({ audit })).toMatchObject({ kind: 'yes' });
    });

    it('counts no page it was only refused as one to fix', () => {
      const audit = checked(95, {
        ...read(6, 2),
        issues: [{ kind: 'closed', pages: at(2) }],
      });

      expect(site({ audit })).toMatchObject({
        pages: { total: 4, problem: 0, warning: 0, fine: 4 },
      });
    });

    it('says what is to fix on the website as a whole', () => {
      const audit = checked(95, {
        ...read(4, 0),
        issues: [{ kind: 'sitemap_none', pages: [] }],
      });

      expect(site({ audit })).toMatchObject({ wholeSite: true });
    });

    it('says when the check stopped at the most pages it reads', () => {
      expect(site({ audit: checked(95, { limited: true }) })).toMatchObject({
        limited: true,
      });
    });

    it('does not call a check that was cut short healthy', () => {
      expect(site({ audit: checked(100, { whole: false }) })).toEqual({
        kind: 'partial',
        pages: 50,
        date,
      });
    });

    it('is checking while a check runs, whatever came before', () => {
      expect(site({ auditing: true, audit: checked(92) })).toEqual({
        kind: 'checking',
      });
    });

    it('does not answer from a check older than 5 weeks', () => {
      expect(site({ audit: checked(92, { date: old }) })).toEqual({
        kind: 'stale',
        date: old.toISOString(),
      });
    });
  });
});
