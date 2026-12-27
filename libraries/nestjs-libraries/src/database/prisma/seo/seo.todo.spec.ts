import { BrandMatch } from './seo.matching';
import { keepTodos, SeoTodoDraft, todoInput } from './seo.todo';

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

const page = (domain: string, title: string | null = null) => ({
  url: `https://${domain}/page`,
  domain,
  title,
});

const answer = (
  question: string,
  named: boolean,
  others: string[],
  ...domains: string[]
) => ({
  question,
  status: 'answered',
  answer: 'SECRET ANSWER TEXT',
  brands: [brand('Acme', true, named), brand('Buffer', false, false)],
  citations: domains.map((domain) => page(domain, `Page on ${domain}`)),
  others,
});

const CHECK = { brand: 'Acme', domain: 'acme.com' };
const RIVALS = [{ name: 'Buffer', domain: 'buffer.com' }];

// named once in four answers. reddit.com and blog.example were cited beside
// Hootsuite, quiet.example only beside nobody
const input = todoInput(CHECK, RIVALS, [
  answer(BEST, true, [], 'acme.com', 'quiet.example'),
  answer(BEST, false, ['Hootsuite'], 'reddit.com', 'buffer.com'),
  answer(CHEAP, false, ['Hootsuite'], 'reddit.com', 'blog.example'),
  answer(CHEAP, false, [], 'quiet.example'),
]);

const draft = (patch: Partial<SeoTodoDraft> = {}): SeoTodoDraft => ({
  kind: 'video',
  title: 'Make a video about the cheapest scheduler',
  why: 'AI named Hootsuite instead of you for this question.',
  question: CHEAP,
  domain: null,
  ...patch,
});

describe('what the model is told', () => {
  it('gets counts and gaps, never the text of an answer', () => {
    expect(input).toEqual({
      brand: 'Acme',
      website: 'acme.com',
      score: { percent: 25, named_in_answers: 1, answers: 4 },
      questions: [BEST, CHEAP],
      brands: [
        { name: 'Hootsuite', kind: 'other', answers: 2 },
        { name: 'Acme', kind: 'own', answers: 1 },
        { name: 'Buffer', kind: 'listed', answers: 0 },
      ].sort((a, b) => b.answers - a.answers),
      sources: expect.arrayContaining([
        {
          domain: 'reddit.com',
          kind: 'community',
          answers: 2,
          title: 'Page on reddit.com',
          rivals_named: ['Hootsuite'],
        },
        {
          domain: 'quiet.example',
          kind: 'other',
          answers: 2,
          title: 'Page on quiet.example',
          rivals_named: [],
        },
      ]),
      gaps: [{ question: CHEAP, answers: 2, named_instead: ['Hootsuite'] }],
    });
    expect(JSON.stringify(input)).not.toContain('SECRET');
  });

  it('has no score when nothing was answered', () => {
    const none = todoInput(CHECK, [], [
      { ...answer(BEST, false, []), status: 'no_answer' },
    ]);
    expect(none.score).toBeNull();
    expect(none.questions).toEqual([BEST]);
  });
});

describe('what a to-do list may say', () => {
  it('keeps an action on a question of the check, as the check writes it', () => {
    expect(
      keepTodos(
        [draft({ question: '  what is the CHEAPEST scheduler? ' })],
        input
      )
    ).toEqual([
      {
        id: '1',
        kind: 'video',
        title: 'Make a video about the cheapest scheduler',
        why: 'AI named Hootsuite instead of you for this question.',
        question: CHEAP,
      },
    ]);
  });

  it.each([
    ['a question nobody asked', { question: 'Which tool is the fastest?' }],
    ['no question and no site', { question: null }],
    ['a site no answer used', { kind: 'site', domain: 'made-up.com' }],
    [
      'a real site and a made up question',
      { kind: 'site', question: 'Made up?', domain: 'reddit.com' },
    ],
    ['a video with a site only', { question: null, domain: 'reddit.com' }],
    ['a kind we have no action for', { kind: 'email' }],
  ])('drops an item with %s', (_, patch) => {
    expect(keepTodos([draft(patch)], input)).toEqual([]);
  });

  it('says ask to be added, whatever the model called it', () => {
    expect(
      keepTodos(
        [
          draft({
            kind: 'listing',
            title: 'Take over Reddit',
            why: 'Answers used reddit.com and named Hootsuite.',
            question: null,
            domain: 'www.Reddit.com',
          }),
        ],
        input
      )
    ).toEqual([
      {
        id: '1',
        kind: 'listing',
        title: 'Ask to be added to reddit.com',
        why: 'Answers used reddit.com and named Hootsuite.',
        domain: 'reddit.com',
      },
    ]);
  });

  it.each([
    ["the customer's own site", 'acme.com'],
    ["a rival's site", 'buffer.com'],
    ['a site that named no rival', 'quiet.example'],
  ])('lists nobody on %s', (_, domain) => {
    expect(
      keepTodos([draft({ kind: 'listing', question: null, domain })], input)
    ).toEqual([]);
  });

  it.each([
    ['the question', { question: CHEAP }, { question: CHEAP }],
    [
      'the source',
      { question: null, domain: 'https://www.reddit.com/r/x' },
      { domain: 'reddit.com' },
    ],
  ])('keeps %s behind a site check, to show it', (_, patch, reference) => {
    const say = {
      kind: 'site',
      title: 'Check that AI can read your website',
      why: 'No answer used a page of yours for this question.',
    };
    expect(keepTodos([draft({ ...say, ...patch })], input)).toEqual([
      { id: '1', ...say, ...reference },
    ]);
  });

  it.each([
    'You were named in 1 of 4 answers.',
    'Your score is 25% and Hootsuite was in 2 answers.',
    'Hootsuite was named in two of them.',
    'A B2B tool was not needed here.',
  ])('keeps a why whose numbers are in the check: %s', (why) => {
    expect(keepTodos([draft({ why })], input)).toHaveLength(1);
  });

  it.each([
    ['why', 'Hootsuite was named in 7 answers.'],
    ['why', 'Videos get 10x more views.'],
    ['why', 'Your score is 30%.'],
    ['why', 'Hootsuite was named in three answers.'],
    ['why', 'This brings 1,000 visitors.'],
    ['title', 'Post 3 videos about this'],
  ])('drops a made up number in the %s: %s', (field, text) => {
    expect(keepTodos([draft({ [field]: text })], input)).toEqual([]);
  });

  it.each([
    'This is guaranteed to work.',
    'A video will make you rank for this.',
    'AI will name you once you post this.',
    'You will appear in these answers.',
    'This gets you recommended.',
    'It helps you rank higher.',
    'This is how to be number one.',
    'It will boost your AI score.',
  ])('drops a promise: %s', (why) => {
    expect(keepTodos([draft({ why })], input)).toEqual([]);
  });

  it.each([
    'People who will ask this want a price.',
    'AI did not name you here, so answer it.',
  ])('is not fooled into dropping: %s', (why) => {
    expect(keepTodos([draft({ why })], input)).toHaveLength(1);
  });

  it('drops a title that does not start with an action', () => {
    expect(
      keepTodos([draft({ title: 'Your scheduler video' })], input)
    ).toEqual([]);
  });

  it('cuts a long title at a word, within 80 characters', () => {
    const [todo] = keepTodos(
      [draft({ title: `Make ${'a really long video '.repeat(8)}` })],
      input
    );
    expect(todo.title.length).toBeLessThanOrEqual(80);
    expect(todo.title).toMatch(/^Make a really long video .*(a|really|long|video)…$/);
  });

  it('drops an empty why', () => {
    expect(keepTodos([draft({ why: '  ' })], input)).toEqual([]);
  });

  it('keeps one of each action, five at most', () => {
    const kept = keepTodos(
      [
        draft(),
        draft({ title: 'Record another video for it' }),
        draft({ kind: 'post', title: 'Write a post about price' }),
        draft({ kind: 'page', title: 'Add a page about price' }),
        draft({ question: BEST, title: 'Make a video about scheduling' }),
        draft({
          kind: 'post',
          question: BEST,
          title: 'Write a post about scheduling',
        }),
        draft({
          kind: 'page',
          question: BEST,
          title: 'Add a page about scheduling',
        }),
      ],
      input
    );
    expect(kept.map((p) => [p.id, p.title])).toEqual([
      ['1', 'Make a video about the cheapest scheduler'],
      ['2', 'Write a post about price'],
      ['3', 'Add a page about price'],
      ['4', 'Make a video about scheduling'],
      ['5', 'Write a post about scheduling'],
    ]);
  });
});
