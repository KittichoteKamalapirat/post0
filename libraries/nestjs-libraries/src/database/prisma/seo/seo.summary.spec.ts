import type { SeoRank } from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { insights, rankRows, scoreOf } from './seo.summary';

type Answer = Parameters<typeof insights>[0][number];

const check = { brand: 'Acme', domain: 'acme.com' };
const rivals = [{ name: 'Rival', domain: 'rival.io' }, { name: 'Quiet' }];

const answer = ({
  question = 'Which tool?',
  status = 'answered',
  own = false,
  cited = false,
  listed = [] as string[],
  others = [] as string[] | null,
  sites = [] as string[],
} = {}): Answer => ({
  question,
  status,
  brands: [
    { name: 'Acme', own: true, mentioned: own, cited, firstMention: null },
    ...rivals.map(({ name }) => ({
      name,
      own: false,
      mentioned: listed.includes(name),
      cited: false,
      firstMention: null,
    })),
  ],
  others,
  citations: sites.map((url, index) => ({
    url: `https://${url}`,
    domain: url.split('/')[0],
    title: null,
    position: index + 1,
  })),
});

const of = (...answers: Answer[]) => insights(answers, check, rivals);

describe('mention score', () => {
  it('is null until something is answered', () => {
    expect(scoreOf([])).toBeNull();
    expect(
      of(
        answer({ status: 'pending' }),
        answer({ status: 'no_answer' }),
        answer({ status: 'failed' })
      ).score
    ).toBeNull();
  });

  it('is the share of answered answers that say the name', () => {
    expect(
      of(
        answer({ own: true }),
        answer({ cited: true }),
        answer(),
        answer({ status: 'no_answer' }),
        answer({ status: 'failed' })
      ).score
    ).toEqual({ percent: 33, mentioned: 1, answered: 3 });
  });
});

describe('who AI recommends', () => {
  it('ranks every brand seen by the answers that name it', () => {
    expect(
      of(
        answer({ own: true, listed: ['Rival'], others: ['Buffer'] }),
        answer({ listed: ['Rival'], others: ['BUFFER', 'Later'] }),
        answer({ others: ['buffer.'] }),
        answer({ status: 'failed', others: ['Ghost'] })
      ).brands
    ).toEqual([
      { name: 'Buffer', kind: 'other', count: 3 },
      { name: 'Rival', kind: 'listed', count: 2 },
      { name: 'Acme', kind: 'own', count: 1 },
      { name: 'Later', kind: 'other', count: 1 },
      { name: 'Quiet', kind: 'listed', count: 0 },
    ]);
  });

  it('always lists the customer, first among equals, and every rival', () => {
    const nobody = [
      { name: 'Acme', kind: 'own', count: 0 },
      { name: 'Rival', kind: 'listed', count: 0 },
      { name: 'Quiet', kind: 'listed', count: 0 },
    ];
    expect(of(answer()).brands).toEqual(nobody);
    expect(of().brands).toEqual(nobody);
    expect(
      of(answer({ own: true, others: ['Buffer'] })).brands.map((p) => p.name)
    ).toEqual(['Acme', 'Buffer', 'Rival', 'Quiet']);
  });

  it('counts a brand once in an answer', () => {
    expect(
      of(answer({ listed: ['Rival'], others: ['rival', 'Buffer', 'Buffer'] }))
        .brands
    ).toEqual([
      { name: 'Rival', kind: 'listed', count: 1 },
      { name: 'Buffer', kind: 'other', count: 1 },
      { name: 'Acme', kind: 'own', count: 0 },
      { name: 'Quiet', kind: 'listed', count: 0 },
    ]);
  });
});

describe('sites AI reads', () => {
  it.each([
    ['acme.com', 'own'],
    ['docs.acme.com', 'own'],
    ['rival.io', 'rival'],
    ['blog.rival.io', 'rival'],
    ['reddit.com', 'community'],
    ['old.reddit.com', 'community'],
    ['x.com', 'community'],
    ['news.ycombinator.com', 'community'],
    ['ycombinator.com', 'other'],
    ['notreddit.com', 'other'],
    ['box.com', 'other'],
    ['acme.com.evil.example', 'other'],
  ])('calls %s %s', (domain, kind) => {
    expect(of(answer({ sites: [domain] })).sources).toEqual([
      { domain, kind, count: 1, url: `https://${domain}`, title: null },
    ]);
  });

  it('counts answers, not links, and keeps one example', () => {
    const titled = answer({ sites: ['b.com/two'] });
    titled.citations[0].title = 'Page two';

    expect(
      of(
        answer({ sites: ['b.com/one', 'b.com/other', 'a.com'] }),
        titled,
        answer({ status: 'no_answer', sites: ['c.com'] })
      ).sources
    ).toEqual([
      {
        domain: 'b.com',
        kind: 'other',
        count: 2,
        url: 'https://b.com/two',
        title: 'Page two',
      },
      {
        domain: 'a.com',
        kind: 'other',
        count: 1,
        url: 'https://a.com',
        title: null,
      },
    ]);
  });

  it('keeps the 20 most cited', () => {
    const sites = Array.from({ length: 25 }, (_, i) => `s${i + 10}.com`);
    const { sources } = of(answer({ sites }), answer({ sites: ['s34.com'] }));

    expect(sources).toHaveLength(20);
    expect(sources.slice(0, 2).map((p) => p.domain)).toEqual([
      's34.com',
      's10.com',
    ]);
  });
});

describe('where the customer is missing', () => {
  it('lists the answered questions that never name them, in order', () => {
    expect(
      of(
        answer({ question: 'B?', others: ['Later', 'Buffer'] }),
        answer({ question: 'A?', cited: true }),
        answer({ question: 'B?', others: ['Buffer'], listed: ['Rival'] }),
        answer({ question: 'B?', others: ['Buffer', 'Sprout'] }),
        answer({ question: 'named?', own: true, others: ['Buffer'] }),
        answer({ question: 'named?', others: ['Buffer'] }),
        answer({ question: 'waiting?', status: 'pending' }),
        answer({ question: 'silent?', status: 'no_answer' })
      ).gaps
    ).toEqual([
      // three at most, the most named first
      { question: 'B?', brands: ['Buffer', 'Later', 'Rival'] },
      { question: 'A?', brands: [] },
    ]);
  });
});

describe('an answer nobody could be read from', () => {
  it('does not turn a gap into one that named nobody', () => {
    expect(
      of(
        answer({ question: 'A?', others: null }),
        answer({ question: 'B?', others: null }),
        answer({ question: 'B?' }),
        answer({ question: 'C?', others: null, listed: ['Rival'] }),
        answer({ question: 'D?', others: null }),
        answer({ question: 'D?', others: ['Buffer'] }),
        answer({ question: 'E?' })
      ).gaps
    ).toEqual([
      { question: 'A?', brands: null },
      { question: 'B?', brands: null },
      // a name we do know is still a name it gave
      { question: 'C?', brands: ['Rival'] },
      { question: 'D?', brands: ['Buffer'] },
      { question: 'E?', brands: [] },
    ]);
  });

  it('adds no found brand to the ranking', () => {
    expect(
      of(
        answer({ others: null, listed: ['Rival'] }),
        answer({ others: ['Buffer'] })
      ).brands.filter((p) => p.count)
    ).toEqual([
      { name: 'Rival', kind: 'listed', count: 1 },
      { name: 'Buffer', kind: 'other', count: 1 },
    ]);
  });
});

describe('how tracked keywords move', () => {
  const KEYWORD = 'post scheduler';
  const day = (n: number) => new Date(`2026-12-${n}T09:00:00.000Z`);
  const at = (position: number, keyword = KEYWORD): SeoRank => ({
    keyword,
    status: 'ranked',
    position,
    url: `https://acme.com/${position}`,
    title: 'Acme',
    top: [],
  });
  const missing = (unread = 0): SeoRank => ({
    keyword: KEYWORD,
    status: 'not_ranked',
    top: [],
    ...(unread ? { unread } : {}),
  });
  const failed: SeoRank = { keyword: KEYWORD, status: 'failed' };
  // runs oldest first, one rank each
  const moved = (...ranks: SeoRank[]) =>
    rankRows(
      [KEYWORD],
      ranks.map((rank, index) => ({ date: day(10 + index), ranks: [rank] }))
    )[0];

  it.each([
    ['climbed', at(8), at(5), 'up'],
    ['fell', at(5), at(8), 'down'],
    ['held', at(5), at(5), 'same'],
    ['came into the top 30', missing(), at(30), 'up'],
    ['left the top 30', at(30), missing(), 'down'],
    ['stayed out of it', missing(), missing(), 'same'],
  ])('says it %s', (_, before, now, change) => {
    expect(moved(before, now).change).toBe(change);
  });

  it('claims no move when a result that could not be read might be theirs', () => {
    expect(moved(at(5), missing(2)).change).toBe('unknown');
    expect(moved(missing(2), at(5)).change).toBe('unknown');
  });

  it('calls a keyword checked once new', () => {
    expect(moved(at(5))).toMatchObject({
      change: 'new',
      current: {
        date: '2026-12-10T09:00:00.000Z',
        status: 'ranked',
        position: 5,
        url: 'https://acme.com/5',
      },
      previous: null,
    });
  });

  it('compares with the last run that could check it, and keeps only those', () => {
    const row = moved(at(8), failed, missing());

    expect(row.change).toBe('down');
    expect(row.previous).toMatchObject({ position: 8 });
    expect(row.history).toEqual([
      {
        date: '2026-12-10T09:00:00.000Z',
        status: 'ranked',
        position: 8,
        url: 'https://acme.com/8',
      },
      {
        date: '2026-12-12T09:00:00.000Z',
        status: 'not_ranked',
        position: null,
        url: null,
      },
    ]);
  });

  it('says nothing changed when the latest run could not check it', () => {
    const row = moved(at(8), failed);

    expect(row.current).toMatchObject({ status: 'failed', position: null });
    expect(row.change).toBeNull();
  });

  it('waits for the first run of a keyword added since the last one', () => {
    const [first, second] = rankRows(
      [KEYWORD, 'new one'],
      [{ date: day(10), ranks: [at(3)] }]
    );

    expect(first.change).toBe('new');
    expect(second).toEqual({
      keyword: 'new one',
      current: null,
      previous: null,
      change: null,
      history: [],
    });
  });

  it('matches a keyword however it was capitalised', () => {
    expect(
      rankRows(
        ['Post Scheduler'],
        [
          { date: day(10), ranks: [at(9)] },
          { date: day(17), ranks: [at(3, 'POST SCHEDULER')] },
        ]
      )[0]
    ).toMatchObject({ keyword: 'Post Scheduler', change: 'up' });
  });

  it('has no rows to show before the first run', () => {
    expect(rankRows([KEYWORD], [])).toEqual([
      {
        keyword: KEYWORD,
        current: null,
        previous: null,
        change: null,
        history: [],
      },
    ]);
  });
});
