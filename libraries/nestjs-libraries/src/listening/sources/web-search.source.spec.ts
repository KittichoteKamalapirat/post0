import { ListeningManager } from '../listening.manager';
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

const source = new WebSearchSource(new TavilyWebSearch());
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
  ])('fails on a %s, which is not the same as nothing new', async (status, body) => {
    tavily(status, body);

    await expect(source.search('anything')).rejects.toThrow(`${status}`);
  });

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
      'https://www.reddit.com/r/Cooking/comments/a1/plan',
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
      new Set(['https://www.reddit.com/r/Cooking/comments/a1/plan'])
    );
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
    const manager = new ListeningManager();
    expect(manager.getSources().map((item) => item.identifier)).toEqual([
      'web',
    ]);

    delete process.env.TAVILY_API_KEY;

    expect(manager.getSources()).toEqual([]);
    expect(manager.nameOf('web')).toBe('Reddit and Quora');
  });
});
