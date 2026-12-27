import { BrandMatch } from './seo.matching';
import { pausedEmail, weeklyEmail, WeekRun } from './seo.email';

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
    expect(html).toContain('href="https://post0.test/seo"');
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

    expect(words(html)).toContain('New this week in AI answers: Buffer, Later.');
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
    expect(words(html)).toContain(
      `Write post number 3 “${BEST}” Reason 3.`
    );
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
    expect(html).toContain('/seo"');
    expect(text).toContain('paused');
  });

  it('tells a free workspace its credits do not come back', () => {
    const { html } = pausedEmail(short, { left: 0, monthly: false });

    expect(words(html)).toContain('Free credits are given once');
    expect(html).toContain('/billing"');
    expect(words(html)).not.toContain('by itself');
  });
});
