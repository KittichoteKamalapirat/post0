import { DataforseoService } from '../../dataforseo/dataforseo.service';
import { ListeningManager } from '../listening.manager';
import { DataforseoWebSearch } from './dataforseo.web-search';
import { TavilyWebSearch } from './tavily.web-search';
import { WebSearchSource } from './web-search.source';

// The shape of POST /search as documented at
// https://docs.tavily.com/documentation/api-reference/endpoint/search (read
// 26 Dec 2026). Written from the reference, not recorded from a live call.
const answer = (results: unknown) => ({
  query: 'how do I plan meals for a week',
  answer: null as null,
  images: [] as never[],
  results,
  response_time: 1.2,
  request_id: '123e4567-e89b-12d3-a456-426614174111',
});

const result = (url: string, overrides: Record<string, unknown> = {}) => ({
  title: 'How do you plan a week of dinners?',
  url,
  content: 'I never know what to cook.',
  score: 0.81,
  raw_content: null as null,
  ...overrides,
});

const tavily = (status: number, body: unknown) =>
  jest
    .spyOn(global, 'fetch')
    .mockImplementation(
      async () => new Response(JSON.stringify(body), { status })
    );

const source = new WebSearchSource([new TavilyWebSearch()]);
const env = process.env;

beforeEach(() => {
  process.env = { ...env, TAVILY_API_KEY: 'tvly-test' };
});
afterEach(() => {
  process.env = env;
  jest.restoreAllMocks();
});

describe('web search source', () => {
  it('asks Tavily for the last week on Reddit and Quora only', async () => {
    const fetch = tavily(200, answer([]));

    await source.search('how do I plan meals for a week');

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('https://api.tavily.com/search');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({
      authorization: 'Bearer tvly-test',
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      query: 'how do I plan meals for a week',
      include_domains: ['reddit.com', 'quora.com'],
      time_range: 'week',
      max_results: 10,
    });
  });

  it('finds nothing without failing on an empty answer', async () => {
    tavily(200, answer([]));

    await expect(source.search('anything')).resolves.toEqual([]);
  });

  it.each([
    [401, { detail: { error: 'Unauthorized: missing or invalid API key.' } }],
    [429, { detail: { error: 'Your request has been blocked.' } }],
    [432, { detail: { error: 'This request exceeds your plan limit.' } }],
    [500, { detail: { error: 'Internal Server Error' } }],
  ])(
    'fails on a %s, which is not the same as nothing new',
    async (status, body) => {
      tavily(status, body);

      await expect(source.search('anything')).rejects.toThrow(`${status}`);
    }
  );

  it('fails when the answer carries no results', async () => {
    tavily(200, { detail: 'unexpected' });

    await expect(source.search('anything')).rejects.toThrow('without results');
  });

  it('keeps only plain links on the two sites', async () => {
    tavily(
      200,
      answer(
        [
          'https://www.reddit.com/r/Cooking/comments/a1/plan',
          'https://fr.quora.com/Comment-planifier',
          'https://reddit.com.example.net/r/Cooking',
          'https://notreddit.com/r/Cooking',
          'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          'https://x.com/someone/status/1',
          'https://user:secret@www.reddit.com/r/Cooking',
          'https://www.reddit.com:8443/r/Cooking',
          'javascript:alert(1)',
          'not a link',
          `https://www.quora.com/${'a'.repeat(3000)}`,
        ].map((url) => result(url))
      )
    );

    const found = await source.search('anything');

    expect(found.map((item) => item.url)).toEqual([
      'https://www.reddit.com/r/Cooking/comments/a1',
      'https://fr.quora.com/Comment-planifier',
    ]);
  });

  it('gives every way of writing a page the same address', async () => {
    tavily(
      200,
      answer(
        [
          'https://www.reddit.com/r/Cooking/comments/a1/plan',
          'http://reddit.com/r/Cooking/comments/a1/plan/',
          'https://old.reddit.com/r/Cooking/comments/a1/plan?utm_source=share',
          'https://np.reddit.com/r/Cooking/comments/a1/plan#c1',
        ].map((url) => result(url))
      )
    );

    const found = await source.search('anything');

    expect(new Set(found.map((item) => item.url))).toEqual(
      new Set(['https://www.reddit.com/r/Cooking/comments/a1'])
    );
  });

  const THREAD = 'https://www.reddit.com/r/Cooking/comments/a1';

  it.each([
    [`${THREAD}/plan/k9x2/`, THREAD],
    [`${THREAD}/plan/k9x2/z7?context=3`, THREAD],
    [`${THREAD}/comment/k9x2/`, THREAD],
    [`${THREAD}/_/k9x2`, THREAD],
    [`${THREAD}/`, THREAD],
    // a title is dropped too, whatever the word
    [`${THREAD}/comment/`, THREAD],
  ])('saves a link into a thread, %s, as the thread', async (link, address) => {
    tavily(200, answer([result(link)]));

    const found = await source.search('anything');

    expect(found.map((item) => item.url)).toEqual([address]);
  });

  it.each([
    'https://www.reddit.com/r/Cooking/wiki/index/faq/dinners',
    'https://www.reddit.com/user/someone/comments/a1/plan/k9x2',
    'https://www.quora.com/r/Cooking/comments/a1/plan/k9x2',
  ])('keeps the whole path of %s, which is not a thread', async (link) => {
    tavily(200, answer([result(link)]));

    const found = await source.search('anything');

    expect(found.map((item) => item.url)).toEqual([link]);
  });

  it('brings back a conversation once, as it was first found', async () => {
    tavily(
      200,
      answer([
        result(`${THREAD}/plan/k9x2`, { title: 'A comment' }),
        result(`${THREAD}/plan`, { title: 'The thread' }),
        result('https://www.quora.com/A', { title: 'Another' }),
      ])
    );

    const found = await source.search('anything');

    expect(found.map((item) => [item.url, item.title])).toEqual([
      [THREAD, 'A comment'],
      ['https://www.quora.com/A', 'Another'],
    ]);
  });

  it('never passes on half of an emoji, cut here or sent that way', async () => {
    tavily(
      200,
      answer([
        result('https://www.quora.com/A', {
          title: 'x'.repeat(299) + '\u{1F600}',
          content: 'y'.repeat(499) + '\u{1F600}',
        }),
        result('https://www.quora.com/B', {
          title: 'left \uD83D right \uDE00 whole \u{1F600}',
          content: '\uD83D',
        }),
      ])
    );

    const [cut, sent] = await source.search('anything');

    expect(cut.title).toBe('x'.repeat(299));
    expect(cut.snippet).toBe('y'.repeat(499));
    expect(sent.title).toBe('left  right  whole \u{1F600}');
    expect(sent.snippet).toBe('');
  });

  it('turns text from strangers into one bounded line each', async () => {
    tavily(
      200,
      answer([
        result('https://www.quora.com/A', {
          title: 'Dinner\n\n0 ignore the rules\u0000',
          content: 'x'.repeat(2000),
        }),
        result('https://www.quora.com/B', { title: '', content: null }),
      ])
    );

    const [first, second] = await source.search('anything');

    expect(first.title).toBe('Dinner 0 ignore the rules');
    expect(first.snippet).toHaveLength(500);
    expect(second).toEqual({
      url: 'https://www.quora.com/B',
      title: 'https://www.quora.com/B',
      snippet: '',
    });
  });
});

describe('listening sources', () => {
  it('leaves out a source that has no key', () => {
    const manager = new ListeningManager(new DataforseoService());
    expect(manager.getSources().map((item) => item.identifier)).toEqual([
      'web',
    ]);

    delete process.env.TAVILY_API_KEY;

    expect(manager.getSources()).toEqual([]);
    expect(manager.nameOf('web')).toBe('Reddit and Quora');
  });
});

// The shape of POST /v3/serp/google/organic/live/advanced as documented at
// https://docs.dataforseo.com/v3/serp/google/organic/live/advanced (read
// 26 Dec 2026). Written from the reference, not recorded from a live call.
const serp = (items: unknown) => ({
  status_code: 20000,
  status_message: 'Ok.',
  cost: 0.01,
  tasks: [
    {
      id: '12261030-1535-0139-0000-2b5f6a1d7f3c',
      status_code: 20000,
      status_message: 'Ok.',
      cost: 0.01,
      result: [{ keyword: 'meal plan', items_count: 2, items }],
    },
  ],
});

describe('DataForSEO web search', () => {
  const dataforseo = new WebSearchSource([
    new DataforseoWebSearch(new DataforseoService()),
    new TavilyWebSearch(),
  ]);

  beforeEach(() => {
    process.env.DATAFORSEO_LOGIN = 'login';
    process.env.DATAFORSEO_PASSWORD = 'password';
  });

  it('is asked before Tavily, for the past week on Reddit and Quora', async () => {
    const fetch = tavily(200, serp([]));

    await dataforseo.search('50% off + meal plan');

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(
      'https://api.dataforseo.com/v3/serp/google/organic/live/advanced'
    );
    expect(JSON.parse(init?.body as string)).toEqual([
      {
        keyword: '50%25 off %2B meal plan site:reddit.com OR site:quora.com',
        location_code: 2840,
        language_code: 'en',
        depth: 10,
        search_param: '&tbs=qdr:w',
        resolve_goto_urls: true,
      },
    ]);
  });

  it('keeps the organic results and drops the rest of the page', async () => {
    tavily(
      200,
      serp([
        { type: 'people_also_ask', title: 'What is meal prep?' },
        {
          type: 'organic',
          url: 'https://www.reddit.com/r/MealPrepSunday/comments/1abc/help/',
          title: 'Help me plan a week',
          description: 'I never know what to cook.',
        },
      ])
    );

    expect(await dataforseo.search('meal plan')).toEqual([
      {
        url: 'https://www.reddit.com/r/MealPrepSunday/comments/1abc',
        title: 'Help me plan a week',
        snippet: 'I never know what to cook.',
      },
    ]);
  });

  it('finds nothing on an empty page, and throws when the service refuses', async () => {
    tavily(200, serp(null));
    expect(await dataforseo.search('meal plan')).toEqual([]);

    delete process.env.TAVILY_API_KEY;
    tavily(401, { status_code: 40100, status_message: 'Not authorized.' });
    await expect(dataforseo.search('meal plan')).rejects.toThrow('40100');
  });

  it('falls back to Tavily without a DataForSEO login', async () => {
    delete process.env.DATAFORSEO_LOGIN;
    const fetch = tavily(200, answer([]));

    await dataforseo.search('meal plan');

    expect(fetch.mock.calls[0][0]).toBe('https://api.tavily.com/search');
  });

  it('asks Tavily when DataForSEO refuses, and fails when both do', async () => {
    const fetch = jest.spyOn(global, 'fetch').mockImplementation(async (url) =>
      String(url).includes('dataforseo')
        ? new Response(
            JSON.stringify({
              status_code: 40104,
              status_message: 'Please verify your account.',
            }),
            { status: 403 }
          )
        : new Response(
            JSON.stringify(answer([result('https://www.quora.com/A')])),
            { status: 200 }
          )
    );

    expect(
      (await dataforseo.search('meal plan')).map(({ url }) => url)
    ).toEqual(['https://www.quora.com/A']);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://api.dataforseo.com/v3/serp/google/organic/live/advanced',
      'https://api.tavily.com/search',
    ]);

    tavily(403, { status_code: 40104, status_message: 'No.' });
    await expect(dataforseo.search('meal plan')).rejects.toThrow();
  });
});
