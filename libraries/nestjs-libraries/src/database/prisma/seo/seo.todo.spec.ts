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
          questions: [BEST, CHEAP],
        },
        {
          domain: 'quiet.example',
          kind: 'other',
          answers: 2,
          title: 'Page on quiet.example',
          rivals_named: [],
          questions: [BEST, CHEAP],
        },
      ]),
      gaps: [{ question: CHEAP, answers: 2, named_instead: ['Hootsuite'] }],
    });
    expect(JSON.stringify(input)).not.toContain('SECRET');
  });

  it('has no score when nothing was answered', () => {
    const none = todoInput(
      CHECK,
      [],
      [{ ...answer(BEST, false, []), status: 'no_answer' }]
    );
    expect(none.score).toBeNull();
    expect(none.questions).toEqual([BEST]);
  });
});

describe('what a stranger can put into the list', () => {
  it('sends the model at most 200 characters of a page title', () => {
    const { sources } = todoInput(
      CHECK,
      [],
      [
        {
          ...answer(BEST, false, []),
          citations: [
            page('reddit.com', `Best\n${'very long title '.repeat(40)}`),
          ],
        },
      ]
    );
    expect(sources[0].title!.length).toBeLessThanOrEqual(200);
    expect(sources[0].title).toMatch(/^Best very long title /);
  });

  it.each([
    'Read https://evil.io/win first.',
    'Sign in at ftp://acme.com.evil.co now.',
    'See www.evil.com for more.',
    'Go to free-money.xyz today.',
    'Get it at EVIL.COM today.',
    'Write to hi@evil.ru about it.',
    'Visit reddit.com.evil.co for this.',
    'Visit https://reddit.com@evil.co for this.',
    'Claim it at reddit.com/r/free-money today.',
    'Claim it at https://reddit.com/u/someone today.',
  ])('drops an address that is not from the check: %s', (why) => {
    expect(keepTodos([draft({ why })], input)).toEqual([]);
  });

  it('drops one in the title too', () => {
    expect(
      keepTodos([draft({ title: 'Check evil.com before you post' })], input)
    ).toEqual([]);
  });

  it.each([
    'Answers used reddit.com and named Hootsuite.',
    'Answers used https://www.reddit.com. None named you.',
    'Your site acme.com was not a source here.',
    'No answer used blog.acme.com for this.',
    'AI did not read https://acme.com/pricing for this.',
    'Say your price, e.g. on one page.',
    'Say who it is for, i.e. small teams.',
    'Name your price.Then say who it is for.',
    'Say it works with Node.js and keep robots.txt open.',
  ])('keeps what is no foreign address: %s', (why) => {
    expect(keepTodos([draft({ why })], input)).toHaveLength(1);
  });

  it('keeps an address the customer typed, not one a model found', () => {
    const typed = 'Is Calendly.com better than a scheduler?';
    const own = todoInput(
      CHECK,
      [{ name: 'Otter.ai' }],
      [answer(typed, false, ['Spam.io'], 'reddit.com')]
    );
    const say = (why: string) =>
      keepTodos([draft({ why, question: typed })], own);

    expect(say('People compare you with Calendly.com here.')).toHaveLength(1);
    expect(say('Otter.ai was listed and you were not.')).toHaveLength(1);
    expect(say('Spam.io was there and you were not.')).toEqual([]);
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
            title: 'Take over that blog',
            why: 'Answers used blog.example and named Hootsuite.',
            question: null,
            domain: 'www.Blog.example',
          }),
        ],
        input
      )
    ).toEqual([
      {
        id: '1',
        kind: 'listing',
        title: 'Ask to be added to blog.example',
        why: 'Answers used blog.example and named Hootsuite.',
        domain: 'blog.example',
      },
    ]);
  });

  it.each([
    ["the customer's own site", 'acme.com'],
    ["a rival's site", 'buffer.com'],
    ['a site that named no rival', 'quiet.example'],
    ['a community site, which takes no such request', 'reddit.com'],
  ])('lists nobody on %s', (_, domain) => {
    expect(
      keepTodos([draft({ kind: 'listing', question: null, domain })], input)
    ).toEqual([]);
  });

  // seen with real answers: later.com was cited, and Later was a brand AI named
  it('asks no brand that AI named to list the customer on its own site', () => {
    const named = todoInput(
      CHECK,
      [],
      [answer(BEST, false, ['Hootsuite', 'Later'], 'later.com', 'blog.example')]
    );

    expect(
      keepTodos(
        [
          draft({ kind: 'listing', question: null, domain: 'later.com' }),
          draft({ kind: 'listing', question: null, domain: 'blog.example' }),
        ],
        named
      ).map((p) => p.domain)
    ).toEqual(['blog.example']);
  });

  // reddit.com and quora.com came up for one question each and both for CHEAP
  const forums = todoInput(
    CHECK,
    [],
    [
      answer(BEST, false, ['Hootsuite'], 'youtube.com', 'blog.example'),
      answer(CHEAP, false, ['Hootsuite'], 'reddit.com', 'quora.com'),
      answer(CHEAP, false, [], 'tiktok.com'),
    ]
  );
  const there = (patch: Partial<SeoTodoDraft> = {}) =>
    draft({
      kind: 'community',
      title: 'Ask to be added to Reddit',
      why: 'Answers used this site and named Hootsuite.',
      domain: 'www.Reddit.com',
      ...patch,
    });

  it('tells which questions a source came up for', () => {
    expect(forums.sources.map((p) => [p.domain, p.questions])).toContainEqual([
      'youtube.com',
      [BEST],
    ]);
  });

  it('says answer the question there on a community site', () => {
    expect(keepTodos([there()], forums)).toEqual([
      {
        id: '1',
        kind: 'community',
        title: 'Answer this question on reddit.com',
        why: 'Answers used this site and named Hootsuite.',
        question: CHEAP,
        domain: 'reddit.com',
      },
    ]);
  });

  it('keeps the same question once for each site', () => {
    expect(
      keepTodos([there(), there({ domain: 'quora.com' }), there()], forums).map(
        (p) => p.domain
      )
    ).toEqual(['reddit.com', 'quora.com']);
  });

  it.each([
    ['no question', { question: null }],
    ['no site', { domain: null }],
    ['a site that is no community', { question: BEST, domain: 'blog.example' }],
    ['a site that did not come up for it', { question: BEST }],
    ['a site that named no rival', { domain: 'tiktok.com' }],
  ])('has nothing to answer with %s', (_, patch) => {
    expect(keepTodos([there(patch)], forums)).toEqual([]);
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

  // the input has a count of 2, which must not stand for "twice as often"
  it.each([
    'Hootsuite was named twice as often as you.',
    'Hootsuite got double the answers you did.',
    'You were named half as often.',
    'Hootsuite was named two times more than you.',
    'Hootsuite has 2x the answers you have.',
  ])('drops a comparison that no count states: %s', (why) => {
    expect(keepTodos([draft({ why })], input)).toEqual([]);
  });

  it.each([
    'AI named Hootsuite twice for this.',
    'It was named in two answers, two more than you.',
  ])('keeps a count said in words: %s', (why) => {
    expect(keepTodos([draft({ why })], input)).toHaveLength(1);
  });

  // one answer to one question, so the only counts are 0 and 1
  const single = (title: string | null = null, rival = 'Hootsuite') =>
    todoInput(
      CHECK,
      [],
      [
        {
          ...answer(CHEAP, false, [rival]),
          citations: [page('reddit.com', title)],
        },
      ]
    );

  it('takes no number from the title of a source', () => {
    const titled = single('Best 10 tools of 2026');
    for (const why of [
      'You were named in 10 answers.',
      'Read since 2026 by everyone.',
    ]) {
      expect(keepTodos([draft({ why })], titled)).toEqual([]);
    }
  });

  it('takes a number from a question', () => {
    const question = 'Which app exports 3.5 minute videos in 4K?';
    const asked = todoInput(CHECK, [], [answer(question, false, [])]);
    expect(
      keepTodos(
        [draft({ question, why: 'Show a 3.5 minute export in the video.' })],
        asked
      )
    ).toHaveLength(1);
  });

  it.each([
    'Hootsuite was named in eleven answers.',
    'Hootsuite was named twice.',
    'This is double what you had.',
    'AI read a dozen pages.',
    'Dozens of people ask this.',
    'Half of the answers skipped you.',
    'Twenty people ask this.',
    'Thirty percent of answers named it.',
    'Hundreds of creators search this.',
  ])('drops a number written as a word with nothing behind it: %s', (why) => {
    expect(keepTodos([draft({ why })], single())).toEqual([]);
  });

  it.each([
    'Double-check that AI can read your website.',
    'One answer named Hootsuite instead.',
  ])('keeps a number word that claims nothing: %s', (why) => {
    expect(keepTodos([draft({ why })], single())).toHaveLength(1);
  });

  it('keeps a number that is part of a name', () => {
    expect(
      keepTodos(
        [draft({ why: '1Password and 7-Eleven were named, you were not.' })],
        todoInput(
          CHECK,
          [{ name: '1Password' }, { name: '7-Eleven' }],
          [answer(CHEAP, false, [])]
        )
      )
    ).toHaveLength(1);
  });

  it('keeps a word that the counts support', () => {
    const half = todoInput(
      CHECK,
      [],
      [answer(CHEAP, true, []), answer(CHEAP, false, [])]
    );
    expect(
      keepTodos([draft({ why: 'Half of the two answers named you.' })], half)
    ).toHaveLength(1);
  });

  // grouped by what each one promises
  it.each([
    // that it is certain
    'This is guaranteed to work.',
    'This ensures AI recommends you.',
    'That way you ensure Gemini names you.',
    // what AI will do, or what will happen to you
    'A video will make you rank for this.',
    'AI will name you once you post this.',
    'You will appear in these answers.',
    'You will be named here.',
    'You will be recommended.',
    'You will get mentioned.',
    'It will boost your AI score.',
    "You'll be named by ChatGPT.",
    'Then you’ll appear in these answers.',
    'This will help you get found and listed.',
    'ChatGPT is going to recommend you for this.',
    // that doing it makes AI say their name
    'A video makes AI name you next time.',
    'Answering gets ChatGPT to mention you.',
    'This gets you recommended.',
    'Helps you get named by AI.',
    'It helps AI recommend you.',
    // that the odds or the place go up
    'This doubles your chance of being named.',
    'This increases your chances of a mention.',
    'It helps you rank higher.',
    'This is how to be number one.',
  ])('drops a promise: %s', (why) => {
    expect(keepTodos([draft({ why })], input)).toEqual([]);
  });

  it.each([
    'This gives AI something to quote.',
    'AI did not name you in 2 answers.',
    'AI did not name you here, so answer it.',
    'People who will ask this want a price.',
    'This can help AI understand your price.',
    'This can help you get named.',
    'This may get you mentioned.',
    'It could help AI recommend you.',
    'AI may name you for this.',
    'This may improve your chances.',
    'No answer listed you for this question.',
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
    expect(todo.title).toMatch(
      /^Make a really long video .*(a|really|long|video)…$/
    );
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
