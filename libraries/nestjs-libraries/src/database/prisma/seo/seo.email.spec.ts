import { BrandMatch } from './seo.matching';
import {
  pausedEmail,
  rankEmail,
  rankPausedEmail,
  RankWeek,
  WebsiteWeek,
  weeklyEmail,
  WeekRun,
} from './seo.email';

const BEST = 'Which tool schedules posts?';
const CHEAP = 'What is the cheapest scheduler?';

const brand = (name: string, own: boolean, mentioned: boolean): BrandMatch => ({
  name,
  domain: '',
  own,
  mentioned,
  cited: false,
  firstMention: mentioned ? 0 : null,
});

// one answer: whether it named the customer, and who else it named
const answer = (
  question: string,
  named: boolean,
  { listed = false, others = [] as string[] | null, engine = 'chatgpt' } = {}
) => ({
  question,
  engine,
  status: 'answered',
  brands: [brand('Acme', true, named), brand('Buffer', false, listed)],
  others,
});

const run = (
  checkId: string,
  date: string,
  answers: WeekRun['answers'],
  failed = false
): WeekRun => ({
  checkId,
  failed,
  createdAt: new Date(`${date}T12:00:00Z`),
  answers,
});

const tracker = {
  brand: 'Acme',
  questions: [BEST, CHEAP],
  nextRunAt: new Date('2027-01-03T12:00:00Z'),
};

const thisWeek = (answers: WeekRun['answers'], todos: any[] = []) => ({
  ...run('c2', '2026-12-27', answers),
  todos,
});
const lastWeek = (answers: WeekRun['answers'], date = '2026-12-20') =>
  run('c1', date, answers);

// an assistant that showed no answer to the question
const silent = (question: string, engine: string) => ({
  question,
  engine,
  status: 'no_answer',
  brands: [],
  others: null,
});

// 25%, then 50% of four answers
const QUARTER = [
  answer(BEST, true),
  answer(BEST, false),
  answer(CHEAP, false),
  answer(CHEAP, false),
];
const HALF = [
  answer(BEST, true),
  answer(BEST, false),
  answer(CHEAP, true),
  answer(CHEAP, false),
];

// what a mail program shows of the body
const words = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

describe('the weekly email', () => {
  const site = process.env.FRONTEND_URL;
  beforeAll(() => {
    process.env.FRONTEND_URL = 'https://post0.test/';
  });
  afterAll(() => {
    process.env.FRONTEND_URL = site;
  });

  it('says there is no earlier score, with nothing to compare', () => {
    const { subject, html, text } = weeklyEmail(
      thisWeek(QUARTER),
      null,
      tracker
    );

    expect(subject).toBe('Your AI score this week: 25%');
    expect(words(html)).toContain('AI named Acme in 1 of 4 answers.');
    // the weeks before may have had no answers, so not "your first week"
    expect(words(html)).toContain(
      'There is no earlier score to compare with yet.'
    );
    expect(words(html)).not.toMatch(/you gained|you lost|New this week/);
    expect(html).toContain('href="https://post0.test/seo?result=c2"');
    expect(html).toContain('href="https://post0.test/seo?tab=ai"');
    expect(html).toContain('href="https://post0.test/profile"');
    expect(words(html)).toContain(
      'Stop getting it yourself , or turn it off for everyone'
    );
    expect(text).toBe(
      'Your AI score this week: 25% https://post0.test/seo?result=c2'
    );
  });

  it('says the score went up and which question was gained', () => {
    const { subject, html } = weeklyEmail(
      thisWeek(HALF),
      lastWeek(QUARTER),
      tracker
    );

    expect(subject).toBe('Your AI score this week: 50% (up from 25%)');
    expect(words(html)).toContain('Last week: 25%.');
    expect(words(html)).toContain(`Questions you gained ${CHEAP}`);
    expect(words(html)).not.toContain('Questions you lost');
  });

  it('says the score went down and which question was lost', () => {
    const { subject, html } = weeklyEmail(
      thisWeek(QUARTER),
      lastWeek(HALF),
      tracker
    );

    expect(subject).toBe('Your AI score this week: 25% (down from 50%)');
    expect(words(html)).toContain(`Questions you lost ${CHEAP}`);
    expect(words(html)).not.toContain('Questions you gained');
  });

  it('says it stayed the same', () => {
    const { subject, html } = weeklyEmail(
      thisWeek(HALF),
      lastWeek(HALF),
      tracker
    );

    expect(subject).toBe('Your AI score this week: 50% (same as last week)');
    expect(words(html)).not.toMatch(/you gained|you lost/);
  });

  it('names the day when the last score is older than a week', () => {
    const { subject, html } = weeklyEmail(
      thisWeek(HALF),
      lastWeek(HALF, '2026-12-03'),
      tracker
    );

    expect(subject).toBe('Your AI score this week: 50% (no change)');
    expect(words(html)).toContain('On 3 December: 50%.');
    expect(words(html)).not.toContain('Last week');
  });

  it('compares only the questions both weeks have an answer for', () => {
    const { html } = weeklyEmail(
      thisWeek(HALF),
      lastWeek([answer(BEST, true)]),
      tracker
    );

    expect(words(html)).not.toContain('Questions you gained');
  });

  describe('a question gained or lost', () => {
    const overview = { engine: 'google_ai_overview' };
    const told = (now: WeekRun['answers'], before: WeekRun['answers']) =>
      words(weeklyEmail(thisWeek(now), lastWeek(before), tracker).html);

    it('is not lost because the assistant that named you said nothing', () => {
      expect(
        told(
          [answer(BEST, false), silent(BEST, overview.engine)],
          [answer(BEST, false), answer(BEST, true, overview)]
        )
      ).not.toContain('Questions you lost');
    });

    it('is not gained because that assistant said nothing before', () => {
      expect(
        told(
          [answer(BEST, false), answer(BEST, true, overview)],
          [answer(BEST, false), silent(BEST, overview.engine)]
        )
      ).not.toContain('Questions you gained');
    });

    it('is lost when an assistant that answered both weeks dropped you', () => {
      expect(
        told(
          [answer(BEST, false), silent(BEST, overview.engine)],
          [answer(BEST, true), answer(BEST, true, overview)]
        )
      ).toContain(`Questions you lost ${BEST}`);
    });

    it('is gained when an assistant that answered both weeks names you', () => {
      expect(
        told(
          [answer(BEST, true), answer(BEST, false, overview)],
          [answer(BEST, false), silent(BEST, overview.engine)]
        )
      ).toContain(`Questions you gained ${BEST}`);
    });

    it('is neither when no assistant answered it both weeks', () => {
      const text = told(
        [silent(BEST, 'chatgpt'), answer(BEST, false, overview)],
        [answer(BEST, true), silent(BEST, overview.engine)]
      );
      expect(text).not.toContain('Questions you lost');
      expect(text).not.toContain('Questions you gained');
    });
  });

  it('counts the tracked questions only', () => {
    const { subject } = weeklyEmail(
      thisWeek(HALF),
      lastWeek([...QUARTER, answer('Another question?', true)]),
      tracker
    );

    expect(subject).toBe('Your AI score this week: 50% (up from 25%)');
  });

  it('lists the brands that were not there last week', () => {
    const { html } = weeklyEmail(
      thisWeek([
        answer(BEST, true, { listed: true, others: ['Later', 'Hootsuite'] }),
      ]),
      lastWeek([answer(BEST, true, { others: ['hootsuite'] })]),
      tracker
    );

    expect(words(html)).toContain(
      'New this week in AI answers: Buffer, Later.'
    );
  });

  it('claims no new brand it cannot know was missing last week', () => {
    const { html } = weeklyEmail(
      thisWeek([answer(BEST, true, { listed: true, others: ['Later'] })]),
      lastWeek([answer(BEST, true, { others: null })]),
      tracker
    );

    expect(words(html)).toContain('New this week in AI answers: Buffer.');
    expect(words(html)).not.toContain('Later');
  });

  it('gives the first three things to do, with the question of each', () => {
    const todos = [1, 2, 3, 4].map((n) => ({
      id: String(n),
      kind: 'post',
      title: `Write post number ${n}`,
      why: `Reason ${n}.`,
      // a listing has no question
      ...(n === 2 ? {} : { question: BEST }),
    }));
    const { html } = weeklyEmail(thisWeek(HALF, todos), null, tracker);

    expect(words(html)).toContain(
      `What to do next Write post number 1 “${BEST}” Reason 1. Write post number 2 Reason 2.`
    );
    expect(words(html)).toContain(`Write post number 3 “${BEST}” Reason 3.`);
    expect(words(html)).not.toContain('Write post number 4');
  });

  it('says plainly that a week failed', () => {
    const { subject, html, text } = weeklyEmail(
      { ...run('c2', '2026-12-27', [], true), todos: [] },
      lastWeek(HALF),
      tracker
    );

    expect(subject).toBe('We could not check your AI score this week');
    expect(words(html)).toContain(
      'No assistant could answer about Acme this week, and you were not charged.'
    );
    expect(words(html)).toContain('The next check is on 3 January.');
    expect(words(html)).not.toMatch(/%|you lost/);
    expect(text).toContain(subject);
  });

  it('says so when no assistant gave an answer', () => {
    const { subject, html } = weeklyEmail(
      thisWeek([{ ...answer(BEST, false), status: 'no_answer' }]),
      lastWeek(HALF),
      tracker
    );

    expect(subject).toBe('No AI answers to your questions this week');
    expect(words(html)).not.toContain('%');
  });

  it('escapes everything the customer or the model wrote', () => {
    const evil = '<img src=x onerror="alert(1)">';
    const question = `${evil}?`;
    const { html } = weeklyEmail(
      thisWeek(
        [
          {
            question,
            status: 'answered',
            brands: [brand('Acme', true, true)],
            others: [evil],
          },
        ],
        [
          {
            id: '1',
            kind: 'post',
            title: `Write ${evil}`,
            why: evil,
            question,
          },
        ]
      ),
      lastWeek([
        {
          question,
          status: 'answered',
          brands: [brand('Acme', true, false)],
          others: [],
        },
      ]),
      { ...tracker, brand: evil, questions: [question] }
    );

    expect(html).not.toContain('<img');
    expect(html).not.toContain('onerror="');
    // brand (twice), question, new brand, and a to-do's title, question and why
    expect(html.split('&lt;img').length - 1).toBe(7);
  });
});

describe('the paused email', () => {
  const short = { brand: 'Acme <b>', weeklyCredits: 30 };

  it('tells a monthly plan it starts again by itself', () => {
    const { subject, html, text } = pausedEmail(short, {
      left: 4,
      monthly: true,
    });

    expect(subject).toBe('Your weekly AI check is paused');
    expect(words(html)).toContain(
      'A week uses up to 30 credits and you have 4.'
    );
    expect(words(html)).toContain('starts again by itself');
    expect(html).toContain('Acme &lt;b&gt;');
    expect(html).not.toContain('<b>');
    // a bare /seo can open the overview, which has no switch for this check
    expect(html).toContain('/seo?tab=ai"');
    expect(html).not.toContain('/seo"');
    expect(text).toContain('/seo?tab=ai');
  });

  it('tells a free workspace its credits do not come back', () => {
    const { html } = pausedEmail(short, { left: 0, monthly: false });

    expect(words(html)).toContain(
      'Free credits are given once. With a plan that has monthly credits, the check starts again.'
    );
    expect(html).toContain('/billing"');
    expect(words(html)).not.toContain('by itself');
    expect(words(html)).not.toContain('more credits');
  });

  it('offers a free workspace more credits where they are sold', () => {
    const free = { left: 0, monthly: false, canBuy: true };
    const check = pausedEmail(short, free);
    const ranks = rankPausedEmail(
      { domain: 'acme.com', weeklyCredits: 3 },
      free
    );

    expect(words(check.html)).toContain(
      'With a plan that has monthly credits, or if you get more credits , the check starts again.'
    );
    expect(words(ranks.html)).toContain(
      'or if you get more credits , rank tracking starts again.'
    );
    expect(check.html).toMatch(
      /href="[^"]*\/seo\?tab=ai"[^>]*>get more credits<\/a>/
    );
    expect(ranks.html).toMatch(
      /href="[^"]*\/seo\?tab=ranks"[^>]*>get more credits<\/a>/
    );
    // a plan is still the main way offered
    expect(check.html).toContain('/billing"');
  });

  it('tells a monthly plan the same whether or not packs are sold', () => {
    const plan = { left: 4, monthly: true };

    expect(pausedEmail(short, { ...plan, canBuy: true })).toEqual(
      pausedEmail(short, plan)
    );
  });
});

const checked = '2026-12-27T12:00:00.000Z';
// where a keyword was in one check, null when not in the top results
const spot = (position: number | null) => ({
  date: checked,
  status: position ? ('ranked' as const) : ('not_ranked' as const),
  position,
  url: null,
});
const row = (
  keyword: string,
  change: RankWeek['rows'][number]['change'],
  current: RankWeek['rows'][number]['current'],
  previous: RankWeek['rows'][number]['previous'] = null
) => ({ keyword, change, current, previous, history: [] });
const rankWeek = (rows: RankWeek['rows'], status = 'done'): RankWeek => ({
  domain: 'acme.com',
  place: 'United States (English)',
  depth: 30,
  nextRunAt: '2027-01-03T12:00:00.000Z',
  latest: { lookupId: 'lookup-2', status, date: checked },
  rows,
});
const MOVES = [
  row('post scheduler', 'up', spot(3), spot(8)),
  row('social planner', 'up', spot(5), spot(null)),
  row('social calendar', 'down', spot(12), spot(3)),
  row('auto poster', 'down', spot(null), spot(7)),
  row('buffer alternative', 'same', spot(4), spot(4)),
  row('tiktok scheduler', 'same', spot(null), spot(null)),
  row('pin scheduler', 'new', spot(9)),
  row('reel planner', 'new', spot(null)),
  row('story planner', null, { ...spot(null), status: 'failed' }),
  row('added later', null, null),
];

describe('the weekly Google rank email', () => {
  const site = process.env.FRONTEND_URL;
  beforeAll(() => {
    process.env.FRONTEND_URL = 'https://post0.test/';
  });
  afterAll(() => {
    process.env.FRONTEND_URL = site;
  });

  it('says which keywords moved, and where they are now', () => {
    const { subject, html, text } = rankEmail(rankWeek(MOVES));

    expect(subject).toBe('Your Google rank this week: 2 up, 2 down');
    for (const line of [
      'acme.com on Google, United States (English), checked on 27 December.',
      'post scheduler: up from 8 to 3',
      'social planner: now at 5, it was not in the top 30',
      'social calendar: down from 3 to 12',
      'auto poster: no longer in the top 30, it was at 7',
      'pin scheduler: at 9, checked for the first time',
      'reel planner: not in the top 30, checked for the first time',
      'story planner: could not be checked, and you were not charged for it',
      'No change: buffer alternative at 4; tiktok scheduler not in the top 30.',
    ]) {
      expect(words(html)).toContain(line);
    }
    expect(words(html)).not.toContain('added later');
    expect(html).toContain('href="https://post0.test/seo?tab=ranks"');
    expect(html).toContain('href="https://post0.test/profile"');
    expect(words(html)).toContain(
      'You get this because weekly rank tracking for acme.com is on.'
    );
    expect(text).toBe(`${subject} https://post0.test/seo?tab=ranks`);
  });

  it('counts only one way when nothing moved the other', () => {
    expect(rankEmail(rankWeek(MOVES.slice(0, 1))).subject).toBe(
      'Your Google rank this week: 1 up'
    );
  });

  it('says so when nothing moved', () => {
    expect(rankEmail(rankWeek([MOVES[4], MOVES[5]])).subject).toBe(
      'Your Google rank this week: no change'
    );
  });

  it('claims no change only for what it could compare', () => {
    const unread = row(
      'post scheduler',
      'unknown',
      { ...spot(null), unread: 2 },
      spot(5)
    );
    const { subject, html } = rankEmail(rankWeek([unread]));

    expect(subject).toBe('Your Google rank this week');
    expect(words(html)).toContain(
      'post scheduler: not found, but some results could not be read'
    );
  });

  it('claims no move since a check from over two weeks before', () => {
    const on = (date: string, position: number) => ({
      ...spot(position),
      date,
    });
    const { subject, html } = rankEmail(
      rankWeek([
        row('post scheduler', 'up', spot(3), on('2026-10-01T12:00:00Z', 8)),
        row('social calendar', 'same', spot(4), on('2026-12-12T12:00:00Z', 4)),
        row('auto poster', 'down', spot(9), on('2026-12-13T12:00:00Z', 7)),
      ])
    );

    expect(subject).toBe('Your Google rank this week: 1 down');
    expect(words(html)).toContain('post scheduler: at 3');
    expect(words(html)).toContain('social calendar: at 4');
    expect(words(html)).toContain('auto poster: down from 7 to 9');
    expect(words(html)).not.toContain('No change');
  });

  it('says plainly that a week failed', () => {
    const { subject, html } = rankEmail(rankWeek([MOVES[8]], 'failed'));

    expect(subject).toBe('We could not check your Google rank this week');
    expect(words(html)).toContain(
      'We could not check Google for acme.com this week, and you were not charged. The next check is on 3 January.'
    );
    expect(words(html)).not.toContain('No change');
  });

  it('keeps what the customer wrote out of the subject, and escapes it', () => {
    const evil = '<img src=x onerror="alert(1)">';
    const { subject, html } = rankEmail({
      ...rankWeek([
        row(evil, 'up', spot(1), spot(2)),
        row(evil, 'same', spot(2), spot(2)),
      ]),
      domain: evil,
    });

    expect(subject).toBe('Your Google rank this week: 1 up');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x');
  });

  it('goes inside the weekly AI email when both are on', () => {
    const { subject, html, text } = weeklyEmail(
      thisWeek(HALF),
      lastWeek(QUARTER),
      tracker,
      rankWeek(MOVES)
    );

    expect(subject).toBe('Your AI score this week: 50% (up from 25%)');
    expect(words(html)).toContain('AI named Acme in 2 of 4 answers.');
    expect(words(html)).toContain('Google rank');
    expect(words(html)).toContain('post scheduler: up from 8 to 3');
    expect(html).toContain('href="https://post0.test/seo?result=c2"');
    expect(html).toContain('href="https://post0.test/seo?tab=ranks"');
    expect(words(html)).toContain(
      'You get this because the weekly AI check for Acme and weekly rank tracking for acme.com are on.'
    );
    expect(text).toBe(
      `${subject} https://post0.test/seo?result=c2 Your Google rank this week: 2 up, 2 down https://post0.test/seo?tab=ranks`
    );
  });

  it('goes with a week the AI check failed too', () => {
    const { subject, html } = weeklyEmail(
      { ...run('c2', '2026-12-27', [], true), todos: [] },
      null,
      tracker,
      rankWeek(MOVES)
    );

    expect(subject).toBe('We could not check your AI score this week');
    expect(words(html)).toContain('post scheduler: up from 8 to 3');
  });

  it('says once that tracking is paused, and what a week costs', () => {
    const { subject, html, text } = rankPausedEmail(
      { domain: 'acme.com', weeklyCredits: 3 },
      { left: 1, monthly: true }
    );

    expect(subject).toBe('Your weekly Google rank tracking is paused');
    expect(words(html)).toContain(
      "There are not enough credits for this week's rank check of acme.com"
    );
    expect(words(html)).toContain(
      'A week uses up to 3 credits and you have 1.'
    );
    expect(html).toContain('href="https://post0.test/seo?tab=ranks"');
    expect(text).toContain(subject);
    expect(
      rankPausedEmail(
        { domain: 'acme.com', weeklyCredits: 3 },
        { left: 1, monthly: false }
      ).html
    ).toContain('href="https://post0.test/billing"');
  });

  it('speaks of one credit for one keyword', () => {
    const { html } = rankPausedEmail(
      { domain: 'acme.com', weeklyCredits: 1 },
      { left: 0, monthly: true }
    );

    expect(words(html)).toContain('A week uses up to 1 credit and you have 0.');
  });
});

describe('the website part of a weekly email', () => {
  const site = process.env.FRONTEND_URL;
  beforeAll(() => {
    process.env.FRONTEND_URL = 'https://post0.test/';
  });
  afterAll(() => {
    process.env.FRONTEND_URL = site;
  });

  const month = (value: string, keywords: number, visits: number) => ({
    month: new Date(`2026-${value}-01T00:00:00.000Z`),
    keywords,
    visits,
  });
  const website: WebsiteWeek = {
    domain: 'acme.com',
    place: 'United States (English)',
    latest: month('12', 1234, 230),
    previous: month('11', 1222, 250),
  };
  const plain = (html: string) =>
    html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  it('goes inside the weekly AI email', () => {
    const { subject, html, text } = weeklyEmail(
      { ...run('c2', '2026-12-27', [], true), todos: [] },
      null,
      { brand: 'Acme', questions: [BEST], nextRunAt: new Date() },
      null,
      website
    );

    expect(subject).toBe('We could not check your AI score this week');
    expect(plain(html)).toContain('Your website on Google');
    expect(plain(html)).toContain(
      'acme.com on Google, United States (English), shows up for 1,234 searches (12 more than in November). Estimated visits a month: 230 (20 fewer than in November).'
    );
    expect(plain(html)).toContain(
      'An estimate from search positions, not your real traffic.'
    );
    expect(html).toContain('href="https://post0.test/seo?tab=overview"');
    expect(text).toContain(
      'Your website shows up for 1,234 searches on Google https://post0.test/seo?tab=overview'
    );
  });

  it('goes inside the rank email when no AI email carries it', () => {
    const { subject, html, text } = rankEmail(rankWeek([]), {
      ...website,
      latest: month('12', 1, 0),
      previous: month('11', 1, 0),
    });

    expect(subject).toBe('Your Google rank this week');
    expect(plain(html)).toContain(
      'shows up for 1 search (the same as in November). Estimated visits a month: 0 (the same as in November).'
    );
    expect(text).toContain('Your website shows up for 1 search on Google');
  });

  it('compares nothing in the first month, and escapes the domain', () => {
    const { html } = rankEmail(rankWeek([]), {
      ...website,
      domain: '<img src=x>.com',
      previous: null,
    });

    expect(plain(html)).toContain(
      'shows up for 1,234 searches. Estimated visits a month: 230.'
    );
    expect(html).toContain('&lt;img src=x&gt;.com');
    expect(html).not.toContain('<img src=x>');
  });
});
