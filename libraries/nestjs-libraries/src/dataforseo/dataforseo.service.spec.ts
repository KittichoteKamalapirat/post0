import { DataforseoError, DataforseoService } from './dataforseo.service';

const reply = (body: unknown, status = 200) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
  });

const envelope = (task: object, extra: object = {}) => ({
  status_code: 20000,
  status_message: 'Ok.',
  tasks: [{ id: 'task-1', status_code: 20000, cost: 0, ...task }],
  ...extra,
});

describe('DataforseoService', () => {
  const env = process.env;
  const realFetch = global.fetch;
  let fetchMock: jest.Mock;
  const service = new DataforseoService();

  beforeEach(() => {
    process.env = {
      ...env,
      DATAFORSEO_LOGIN: 'me@example.com',
      DATAFORSEO_PASSWORD: 'secret',
    };
    delete process.env.DATAFORSEO_URL;
    fetchMock = jest.fn();
    global.fetch = fetchMock;
  });

  afterEach(() => {
    process.env = env;
    global.fetch = realFetch;
  });

  const answer = (body: unknown, status?: number) =>
    fetchMock.mockImplementation(async () => reply(body, status));
  const sent = () => JSON.parse(fetchMock.mock.calls[0][1].body);

  it('is set up only with both credentials', () => {
    expect(service.enabled()).toBe(true);
    process.env.DATAFORSEO_PASSWORD = '';
    expect(service.enabled()).toBe(false);
  });

  describe('requests', () => {
    it('posts the one task with basic auth and returns it', async () => {
      answer(
        envelope({ id: 'abc', status_code: 20100, status_message: 'Task Created.' }, { cost: 0.004 })
      );

      const task = await service.post('/v3/some/task_post', { keyword: 'k' });

      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://api.dataforseo.com/v3/some/task_post');
      expect(init.method).toBe('POST');
      expect(init.headers.Authorization).toBe(
        `Basic ${Buffer.from('me@example.com:secret').toString('base64')}`
      );
      expect(init.headers['Content-Type']).toBe('application/json');
      expect(init.signal).toBeInstanceOf(AbortSignal);
      expect(sent()).toEqual([{ keyword: 'k' }]);
      expect(task).toEqual({
        id: 'abc',
        statusCode: 20100,
        statusMessage: 'Task Created.',
        cost: 0,
        result: null,
      });
    });

    it('takes the cost from the response when the task has none', async () => {
      answer(envelope({ cost: undefined }, { cost: 0.004 }));

      expect((await service.get('/v3/x')).cost).toBe(0.004);
    });

    it('uses another host when one is set', async () => {
      process.env.DATAFORSEO_URL = 'https://sandbox.dataforseo.com';
      answer(envelope({}));

      await service.get('/v3/x');

      expect(fetchMock.mock.calls[0][0]).toBe(
        'https://sandbox.dataforseo.com/v3/x'
      );
    });

    it.each([
      [
        'a refused login',
        { status_code: 40100, status_message: 'Not authorized.' },
        401,
        { code: 401, cost: 0 },
      ],
      [
        'an error page',
        '<html>bad gateway</html>',
        502,
        { code: 502, cost: 0 },
      ],
      [
        'a failure with a 200',
        { status_code: 40200, status_message: 'Payment Required.' },
        200,
        { code: 40200, cost: 0 },
      ],
      [
        'a failure that was billed',
        { status_code: 50000, cost: 0.004, tasks: [] },
        200,
        { code: 50000, cost: 0.004 },
      ],
      [
        'a success that is not JSON',
        'nonsense',
        200,
        { code: 200, cost: 0 },
      ],
    ])('throws on %s without trying again', async (_, body, status, error) => {
      answer(body, status);

      await expect(
        service.post('/v3/x/task_post', {})
      ).rejects.toMatchObject({ name: 'DataforseoError', ...error });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['a refusal', { status_code: 40200, cost: 0 }, 200, true],
      ['a refused login', { status_code: 40100, cost: 0 }, 401, true],
      ['a refusal that names no cost', { status_code: 40100 }, 401, false],
      [
        'a failure that was billed',
        { status_code: 50000, cost: 0.004, tasks: [] },
        200,
        false,
      ],
      ['an error page', '<html>bad gateway</html>', 502, false],
      ['a success that is not JSON', 'nonsense', 200, false],
    ])(
      'says whether %s is known to have cost nothing',
      async (_, body, status, free) => {
        answer(body, status);

        await expect(
          service.post('/v3/x/task_post', {})
        ).rejects.toMatchObject({ free });
      }
    );

    it('does not try again after a timeout, which may be billed', async () => {
      fetchMock.mockRejectedValue(
        Object.assign(new Error('timed out'), { name: 'TimeoutError' })
      );

      await expect(service.post('/v3/x/task_post', {})).rejects.toMatchObject({
        code: 0,
        cost: 0,
        free: false,
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('submitting a question', () => {
    const created = envelope({
      id: 'task-9',
      status_code: 20100,
      status_message: 'Task Created.',
      cost: 0.0012,
    });
    const common = {
      keyword: 'Is 100%25 %2B tax fine?',
      location_code: 2840,
      language_code: 'en',
      tag: 'answer-1',
    };

    it.each([
      [
        'chatgpt',
        '/v3/ai_optimization/chat_gpt/llm_scraper/task_post',
        common,
      ],
      ['gemini', '/v3/ai_optimization/gemini/llm_scraper/task_post', common],
      [
        'google_ai_overview',
        '/v3/serp/google/organic/task_post',
        {
          ...common,
          depth: 10,
          load_async_ai_overview: true,
          resolve_goto_urls: true,
        },
      ],
    ] as const)('asks %s', async (engine, path, task) => {
      answer(created);

      expect(
        await service.submitAiAnswer(engine, 'Is 100% + tax fine?', 'answer-1')
      ).toEqual({ taskId: 'task-9', cost: 0.0012 });
      expect(fetchMock.mock.calls[0][0]).toBe(
        `https://api.dataforseo.com${path}`
      );
      expect(sent()).toEqual([task]);
    });

    it('throws when the task is refused, once', async () => {
      answer(
        envelope({
          status_code: 40501,
          status_message: "Invalid Field: 'keyword'.",
        })
      );

      await expect(
        service.submitAiAnswer('chatgpt', 'Question?', 'a')
      ).rejects.toMatchObject({ code: 40501 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('reading an answer', () => {
    const done = (result: unknown) =>
      answer(envelope({ result: [result] }));

    it.each([20100, 40601, 40602])(
      'is still pending on status %s',
      async (status_code) => {
        answer(envelope({ status_code, result: null }));

        expect(await service.readAiAnswer('chatgpt', 'task-1')).toEqual({
          state: 'pending',
        });
      }
    );

    it.each([
      ['chatgpt', '/v3/ai_optimization/chat_gpt/llm_scraper'],
      ['gemini', '/v3/ai_optimization/gemini/llm_scraper'],
    ] as const)('reads a %s answer and its sources', async (engine, path) => {
      done({
        markdown: 'Use **Acme**\0.',
        sources: [
          {
            url: 'https://www.acme.com/a?utm_source=chatgpt.com&utm_medium=ai&page=2&gclid=1#top',
          },
          { url: 'https://www.acme.com/a?page=2&fbclid=x', title: 'Acme\0 guide' },
          { url: 'http://blog.rival.io/post?msclkid=z', title: 'Rival' },
          { url: 'javascript:alert(1)', title: 'Bad' },
          { url: 'ftp://files.example.com/x' },
          { url: 'not a url' },
          { title: 'No address' },
        ],
      });

      expect(await service.readAiAnswer(engine, 'task/1')).toEqual({
        state: 'answered',
        answer: 'Use **Acme**.',
        citations: [
          {
            url: 'https://www.acme.com/a?page=2',
            domain: 'acme.com',
            title: 'Acme guide',
            position: 1,
          },
          {
            url: 'http://blog.rival.io/post',
            domain: 'blog.rival.io',
            title: 'Rival',
            position: 2,
          },
        ],
      });
      expect(fetchMock.mock.calls[0][0]).toBe(
        `https://api.dataforseo.com${path}/task_get/advanced/task%2F1`
      );
      expect(fetchMock.mock.calls[0][1].method).toBe('GET');
    });

    it('reads an AI Overview with the references of its parts', async () => {
      done({
        items: [
          { type: 'organic', url: 'https://elsewhere.com/' },
          {
            type: 'ai_overview',
            markdown: 'Acme is one choice.',
            references: [{ url: 'https://acme.com/', title: 'Acme' }],
            items: [
              { references: [{ url: 'https://reviews.example.com/best' }] },
              { text: 'no references' },
            ],
          },
        ],
      });

      const read = await service.readAiAnswer('google_ai_overview', 'task-1');

      expect(read).toMatchObject({
        state: 'answered',
        answer: 'Acme is one choice.',
      });
      expect(
        read.state === 'answered' && read.citations.map((c) => c.domain)
      ).toEqual(['acme.com', 'reviews.example.com']);
    });

    it.each([
      ['there is no overview', { items: [{ type: 'organic' }] }],
      ['the overview is empty', { items: [{ type: 'ai_overview' }] }],
    ])('has no answer when %s', async (_, result) => {
      done(result);

      expect(
        await service.readAiAnswer('google_ai_overview', 'task-1')
      ).toEqual({ state: 'no_answer', answer: null, citations: [] });
    });

    it('has no answer when Google found no results', async () => {
      answer(
        envelope({
          status_code: 40102,
          status_message: 'No Search Results.',
          result: null,
        })
      );

      expect(
        (await service.readAiAnswer('google_ai_overview', 'task-1')).state
      ).toBe('no_answer');
    });

    it.each([
      ['the task failed', 'chatgpt', { status_code: 40101, result: null }],
      ['a scraper sent no text', 'gemini', { result: [{ sources: [] }] }],
      ['the search has no items', 'google_ai_overview', { result: [{}] }],
      ['nothing came with it', 'google_ai_overview', { result: null }],
    ] as const)('failed when %s', async (_, engine, task) => {
      answer(envelope(task));

      expect(await service.readAiAnswer(engine, 'task-1')).toEqual({
        state: 'failed',
        answer: null,
        citations: [],
      });
    });

    it.each([
      [
        'chatgpt',
        (text: string) => ({ markdown: text }),
      ],
      [
        'google_ai_overview',
        (text: string) => ({
          items: [{ type: 'ai_overview', markdown: text }],
        }),
      ],
    ] as const)('keeps no more of a long %s answer than a limit', async (engine, result) => {
      const long = async (text: string) => {
        done(result(text));
        const read = await service.readAiAnswer(engine, 'task-1');
        return read.state === 'answered' ? read.answer : '';
      };

      expect(await long('a'.repeat(20000))).toHaveLength(20000);
      expect(await long('a'.repeat(100000))).toHaveLength(20000);
      expect(await long(`${'a '.repeat(9999)}Acmeride`)).toBe(
        'a '.repeat(9999).trim()
      );
      expect(await long(`${'a'.repeat(19999)}\u{1F600}`)).toBe(
        'a'.repeat(19999)
      );
    });

    it('reports a cost that comes with the result', async () => {
      answer(envelope({ cost: 0.002, result: [{ markdown: 'Hi' }] }));

      expect(await service.readAiAnswer('chatgpt', 'task-1')).toMatchObject({
        cost: 0.002,
      });
    });

    it('throws when the provider could not be asked', async () => {
      answer({ status_code: 50000 }, 500);

      await expect(
        service.readAiAnswer('chatgpt', 'task-1')
      ).rejects.toMatchObject({ code: 500 });
    });
  });

  describe('an answer in one live call', () => {
    const live = (task: object) => answer(envelope(task));

    it('asks the live endpoint once and reads what came back', async () => {
      live({
        cost: 0.004,
        result: [
          {
            markdown: 'Try **Acme**.',
            sources: [{ url: 'https://www.acme.com/a?utm_source=x' }],
          },
        ],
      });

      expect(
        await service.liveAiAnswer('chatgpt', 'Which 100% + tax app is best?')
      ).toEqual({
        state: 'answered',
        answer: 'Try **Acme**.',
        citations: [
          {
            url: 'https://www.acme.com/a',
            domain: 'acme.com',
            title: null,
            position: 1,
          },
        ],
        cost: 0.004,
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toBe(
        'https://api.dataforseo.com/v3/ai_optimization/chat_gpt/llm_scraper/live/advanced'
      );
      expect(sent()).toEqual([
        {
          keyword: 'Which 100%25 %2B tax app is best?',
          location_code: 2840,
          language_code: 'en',
        },
      ]);
    });

    it('says what an answer with no text cost', async () => {
      live({ cost: 0.004, result: [{ sources: [] }] });

      expect(await service.liveAiAnswer('chatgpt', 'Which app?')).toEqual({
        state: 'failed',
        answer: null,
        citations: [],
        cost: 0.004,
      });
    });

    it('throws when the provider refuses, without trying again', async () => {
      live({ status_code: 40501, status_message: 'Invalid Field.', cost: 0 });

      await expect(
        service.liveAiAnswer('chatgpt', 'Which app?')
      ).rejects.toMatchObject({ code: 40501, cost: 0, free: true });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  // one response per call, matched by the path asked for
  const route = (answers: Record<string, () => Response | Promise<Response>>) =>
    fetchMock.mockImplementation(async (url: string) => {
      const key = Object.keys(answers).find((p) => url.endsWith(p));
      return answers[key as string]();
    });
  const bodyFor = (path: string) =>
    JSON.parse(
      fetchMock.mock.calls.find(([url]) => url.endsWith(path))[1].body
    )[0];

  const suggestions = 'keyword_suggestions/live';
  const ideas = 'keyword_ideas/live';
  const serp = 'serp/google/organic/live/advanced';

  const row = (keyword: string, volume?: number, extra: object = {}) => ({
    keyword,
    keyword_info: { search_volume: volume ?? null, cpc: 1.5 },
    keyword_properties: { keyword_difficulty: 42 },
    search_intent_info: { main_intent: 'commercial' },
    ...extra,
  });
  const found = (result: object, cost: number) => () =>
    reply(envelope({ cost, result: [result] }));

  // shapes as in docs.dataforseo.com/v3/dataforseo_labs/google/
  // ranked_keywords/live
  describe('website searches', () => {
    const path = 'ranked_keywords/live';
    const ranked = (
      keyword: unknown,
      position: unknown,
      volume: unknown,
      url: unknown = 'https://acme.com/page'
    ) => ({
      se_type: 'google',
      keyword_data: { keyword, keyword_info: { search_volume: volume } },
      ranked_serp_element: {
        serp_item: { type: 'organic', rank_group: position, url },
      },
    });
    const list = (items: unknown) => ({
      se_type: 'google',
      target: 'acme.com',
      total_count: 3,
      items,
    });
    const near = [
      ['ranked_serp_element.serp_item.rank_group', '>=', 11],
      'and',
      ['ranked_serp_element.serp_item.rank_group', '<=', 100],
      'and',
      ['keyword_data.keyword_info.search_volume', '>', 0],
    ];

    it('asks for at most 50 searches below page 1, nearest first', async () => {
      route({
        [path]: found(
          list([
            ranked('post scheduler', 24, 480),
            ranked('schedule reels', 12, 90, 'https://acme.com/reels'),
            ranked('schedule posts', 12, 320, 'javascript:alert(1)'),
          ]),
          0.018
        ),
      });

      const answered = await service.websiteSearches('acme.com', 'gb');

      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
        'https://api.dataforseo.com/v3/dataforseo_labs/google/ranked_keywords/live',
      ]);
      expect(bodyFor(path)).toEqual({
        target: 'acme.com',
        location_code: 2826,
        language_code: 'en',
        item_types: ['organic'],
        ignore_synonyms: true,
        include_clickstream_data: false,
        limit: 50,
        filters: near,
        order_by: [
          'ranked_serp_element.serp_item.rank_group,asc',
          'keyword_data.keyword_info.search_volume,desc',
        ],
      });
      expect(answered).toEqual({
        searches: [
          { keyword: 'schedule posts', position: 12, volume: 320, url: null },
          {
            keyword: 'schedule reels',
            position: 12,
            volume: 90,
            url: 'https://acme.com/reels',
          },
          {
            keyword: 'post scheduler',
            position: 24,
            volume: 480,
            url: 'https://acme.com/page',
          },
        ],
        cost: 0.018,
      });
    });

    // to see whether a search somebody worked on has moved, onto page 1 too
    it('also asks where the named searches rank now', async () => {
      route({ [path]: found(list([ranked('post scheduler', 8, 480)]), 0.012) });

      const { searches } = await service.websiteSearches('acme.com', 'us', [
        'post scheduler',
      ]);

      expect(bodyFor(path).filters).toEqual([
        near,
        'or',
        ['keyword_data.keyword', 'in', ['post scheduler']],
      ]);
      expect(searches.map((p) => p.position)).toEqual([8]);
    });

    it.each([
      ['no rows', list(null)],
      ['an empty list', list([])],
    ])('finds none in %s, and still says the cost', async (_, result) => {
      answer(envelope({ cost: 0.012, result: [result] }));

      expect(await service.websiteSearches('acme.com', 'us')).toEqual({
        searches: [],
        cost: 0.012,
      });
    });

    it('finds none where there are no search results', async () => {
      answer(
        envelope({
          status_code: 40102,
          status_message: 'No Search Results.',
          cost: 0.012,
        })
      );

      expect(await service.websiteSearches('acme.com', 'us')).toEqual({
        searches: [],
        cost: 0.012,
      });
    });

    it.each([
      ['no result', null],
      ['no list of rows', { se_type: 'google' }],
      ['rows that are not a list', list({ 0: ranked('a', 12, 10) })],
      ['rows with no position', list([ranked('a', undefined, 10)])],
      ['rows with no number of searches', list([ranked('a', 12, null)])],
    ])(
      'cannot read %s, and says so with what was billed',
      async (_, result) => {
        answer(envelope({ cost: 0.012, result: [result] }));

        const failed = await service
          .websiteSearches('acme.com', 'us')
          .catch((err) => err);

        expect(failed).toBeInstanceOf(DataforseoError);
        expect(failed).toMatchObject({ cost: 0.012 });
      }
    );

    it('steps over a row it cannot read beside good ones', async () => {
      route({
        [path]: found(
          list([null, ranked('', 12, 10), ranked('a', 13, 10)]),
          0.012
        ),
      });

      expect(
        (await service.websiteSearches('acme.com', 'us')).searches.map(
          (p) => p.keyword
        )
      ).toEqual(['a']);
    });
  });

  // shapes as in docs.dataforseo.com/v3/dataforseo_labs/google/
  // domain_rank_overview/live and historical_rank_overview/live
  describe('website numbers', () => {
    const current = 'domain_rank_overview/live';
    const history = 'historical_rank_overview/live';
    const organic = (extra: object = {}) => ({
      pos_1: 7,
      pos_2_3: 13,
      pos_4_10: 51,
      pos_11_20: 102,
      pos_21_30: 90,
      pos_31_40: 80,
      pos_41_50: 60,
      pos_51_60: 50,
      pos_61_70: 40,
      pos_71_80: 30,
      pos_81_90: 20,
      pos_91_100: 10,
      etv: 1234.56,
      count: 553,
      estimated_paid_traffic_cost: 99.5,
      is_new: 4,
      is_up: 3,
      is_down: 2,
      is_lost: 1,
      ...extra,
    });
    const numbers = {
      keywords: 553,
      top3: 20,
      from4To10: 51,
      from11To20: 102,
      from21To100: 380,
      visits: 1235,
    };
    const item = (metrics: object = { organic: organic() }, extra = {}) => ({
      se_type: 'google',
      metrics,
      ...extra,
    });
    const overview = (items: unknown) => ({
      se_type: 'google',
      target: 'acme.com',
      location_code: 2826,
      language_code: 'en',
      total_count: 1,
      items_count: 1,
      items,
    });

    beforeEach(() => {
      jest.useFakeTimers().setSystemTime(new Date('2026-12-29T10:00:00Z'));
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    it('asks for the website in the market, once', async () => {
      route({ [current]: found(overview([item()]), 0.01212) });

      const answered = await service.websiteNumbers('acme.com', 'gb');

      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
        'https://api.dataforseo.com/v3/dataforseo_labs/google/domain_rank_overview/live',
      ]);
      expect(bodyFor(current)).toEqual({
        target: 'acme.com',
        location_code: 2826,
        language_code: 'en',
      });
      // counted for the month it was asked in
      expect(answered).toEqual({
        months: [{ month: new Date('2026-12-01T00:00:00Z'), ...numbers }],
        cost: 0.01212,
      });
    });

    it('asks for the last 12 months and returns them oldest first', async () => {
      route({
        [history]: found(
          overview([
            item(undefined, { year: 2026, month: 12 }),
            item(
              { organic: organic({ count: 500, etv: 0 }) },
              { year: 2026, month: 11 }
            ),
          ]),
          0.1344
        ),
      });

      const answered = await service.websiteHistory('acme.com', 'th');

      expect(bodyFor(history)).toEqual({
        target: 'acme.com',
        location_code: 2764,
        language_code: 'th',
        date_from: '2026-01-01',
      });
      expect(answered).toEqual({
        months: [
          {
            month: new Date('2026-11-01T00:00:00Z'),
            ...numbers,
            keywords: 500,
            visits: 0,
          },
          { month: new Date('2026-12-01T00:00:00Z'), ...numbers },
        ],
        cost: 0.1344,
      });
    });

    // no positions to tell, which is not the same as a 0 in each of them
    it('takes a website that ranks for nothing as a count of none', async () => {
      route({
        [current]: found(overview([item({ organic: { count: 0, etv: 0 } })]), 0),
      });

      expect((await service.websiteNumbers('new.com', 'us')).months).toEqual([
        {
          month: new Date('2026-12-01T00:00:00Z'),
          keywords: 0,
          top3: null,
          from4To10: null,
          from11To20: null,
          from21To100: null,
          visits: 0,
        },
      ]);
    });

    it('does not call a position it was not told a 0', async () => {
      route({
        [current]: found(
          overview([
            item({
              organic: organic({ pos_2_3: undefined, pos_91_100: null }),
            }),
          ]),
          0
        ),
      });

      expect((await service.websiteNumbers('acme.com', 'us')).months).toEqual([
        {
          month: new Date('2026-12-01T00:00:00Z'),
          ...numbers,
          top3: null,
          from21To100: null,
        },
      ]);
    });

    it.each([
      ['no rows', overview(null)],
      ['an empty list', overview([])],
    ])('finds nothing in %s, and still says the cost', async (_, result) => {
      answer(envelope({ cost: 0.012, result: [result] }));

      expect(await service.websiteNumbers('acme.com', 'us')).toEqual({
        months: [],
        cost: 0.012,
      });
      expect(await service.websiteHistory('acme.com', 'us')).toEqual({
        months: [],
        cost: 0.012,
      });
    });

    const dated = (metrics: object) =>
      item(metrics, { year: 2026, month: 12 });
    it.each([
      ['no result', null],
      ['no list of rows', { se_type: 'google' }],
      ['rows that are not a list', overview({ 0: item() })],
      ['a row without Google numbers', overview([dated({ paid: {} })])],
      ['only a null row', overview([null])],
      [
        'numbers that are not numbers',
        overview([dated({ organic: organic({ count: null }) })]),
      ],
      [
        'no estimate of visits',
        overview([dated({ organic: organic({ etv: undefined }) })]),
      ],
      [
        'searches and not one position',
        overview([dated({ organic: { count: 553, etv: 1234 } })]),
      ],
    ])(
      'cannot read %s, and says so with what was billed',
      async (_, result) => {
        answer(envelope({ cost: 0.012, result: [result] }));

        for (const ask of [
          () => service.websiteNumbers('acme.com', 'us'),
          () => service.websiteHistory('acme.com', 'us'),
        ]) {
          const failed = await ask().catch((err) => err);
          expect(failed).toBeInstanceOf(DataforseoError);
          expect(failed).toMatchObject({ cost: 0.012 });
        }
      }
    );

    it('cannot read a history with one month whose positions are gone', async () => {
      route({
        [history]: found(
          overview([
            item(undefined, { year: 2026, month: 3 }),
            item(
              { organic: { count: 553, etv: 1234 } },
              { year: 2026, month: 4 }
            ),
          ]),
          0.1
        ),
      });

      await expect(
        service.websiteHistory('acme.com', 'us')
      ).rejects.toMatchObject({ cost: 0.1 });
    });

    it('steps over a null row beside good ones', async () => {
      route({
        [current]: found(overview([null, item()]), 0),
        [history]: found(
          overview([null, item(undefined, { year: 2026, month: 3 })]),
          0
        ),
      });

      expect((await service.websiteNumbers('acme.com', 'us')).months).toEqual([
        { month: new Date('2026-12-01T00:00:00Z'), ...numbers },
      ]);
      expect((await service.websiteHistory('acme.com', 'us')).months).toEqual([
        { month: new Date('2026-03-01T00:00:00Z'), ...numbers },
      ]);
    });

    it('finds nothing where there are no search results', async () => {
      answer(
        envelope({
          status_code: 40102,
          status_message: 'No Search Results.',
          cost: 0.01,
        })
      );

      expect(await service.websiteNumbers('acme.com', 'us')).toEqual({
        months: [],
        cost: 0.01,
      });
    });

    it('leaves out a month with no date', async () => {
      route({
        [history]: found(
          overview([
            item(undefined, { year: 2026, month: 13 }),
            item(undefined, { month: 3 }),
            item(undefined, { year: 2026, month: 3 }),
          ]),
          0.1
        ),
      });

      expect(
        (await service.websiteHistory('acme.com', 'us')).months.map(
          (p) => p.month
        )
      ).toEqual([new Date('2026-03-01T00:00:00Z')]);
    });

    it('throws with what was billed when the provider refuses', async () => {
      answer(
        envelope({
          status_code: 50000,
          status_message: 'Internal Error.',
          cost: 0.012,
        })
      );

      await expect(
        service.websiteNumbers('acme.com', 'us')
      ).rejects.toMatchObject({ code: 50000, cost: 0.012 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('keywordIdeas', () => {
    it('asks both Labs endpoints once, with the market and the seed', async () => {
      route({
        [suggestions]: found({ items: [] }, 0.012),
        [ideas]: found({ items: [] }, 0.012),
      });
      const timeout = jest.spyOn(AbortSignal, 'timeout');

      await service.keywordIdeas('100% solo + team', 'th');

      expect(fetchMock.mock.calls.map(([url]) => url).sort()).toEqual([
        'https://api.dataforseo.com/v3/dataforseo_labs/google/keyword_ideas/live',
        'https://api.dataforseo.com/v3/dataforseo_labs/google/keyword_suggestions/live',
      ]);
      const shared = {
        location_code: 2764,
        language_code: 'th',
        limit: 50,
        include_clickstream_data: false,
        include_serp_info: false,
        ignore_synonyms: true,
      };
      expect(bodyFor(suggestions)).toEqual({
        keyword: '100%25 solo %2B team',
        ...shared,
        include_seed_keyword: true,
        exact_match: false,
      });
      expect(bodyFor(ideas)).toEqual({
        keywords: ['100%25 solo %2B team'],
        ...shared,
        closely_variants: false,
      });
      expect(timeout.mock.calls).toEqual([[20000], [20000]]);
      timeout.mockRestore();
    });

    it('merges both lists into typed rows: the seed, then searches that hold it, then the rest', async () => {
      route({
        [suggestions]: found(
          {
            seed_keyword_data: row('Scheduler', 500),
            items: [
              row('free scheduler', 900),
              row('no volume', undefined),
              row('zero volume', 0),
              row('scheduler', 1),
            ],
          },
          0.01212
        ),
        [ideas]: found(
          {
            items: [
              row('Free Scheduler', 900),
              row('planner\u0000', 700, {
                keyword_info: { search_volume: 700, cpc: null },
                keyword_properties: null,
                search_intent_info: { main_intent: 'something new' },
              }),
              { keyword_info: { search_volume: 5 } },
            ],
          },
          0.01224
        ),
      });

      const { keywords, cost } = await service.keywordIdeas('scheduler', 'us');

      expect(keywords).toEqual([
        {
          keyword: 'Scheduler',
          volume: 500,
          difficulty: 42,
          intent: 'commercial',
          cpc: 1.5,
        },
        {
          keyword: 'free scheduler',
          volume: 900,
          difficulty: 42,
          intent: 'commercial',
          cpc: 1.5,
        },
        {
          keyword: 'planner',
          volume: 700,
          difficulty: null,
          intent: null,
          cpc: null,
        },
      ]);
      expect(cost).toBeCloseTo(0.02436);
    });

    it('takes a volume only when it is a number', async () => {
      route({
        [suggestions]: found(
          {
            items: [
              row('a number', 10),
              row('a string', 1, {
                keyword_info: { search_volume: '900', cpc: null },
              }),
            ],
          },
          0
        ),
        [ideas]: found({ items: [] }, 0),
      });

      const { keywords } = await service.keywordIdeas('k', 'us');

      expect(keywords.map((p) => p.keyword)).toEqual(['a number']);
    });

    it('puts the word searched for first, however few its searches', async () => {
      const many = (from: number) =>
        Array.from({ length: 50 }, (_, i) =>
          row(`k${from + i}`, from + i + 100)
        );
      route({
        [suggestions]: found(
          { seed_keyword_data: row('meal prep', 3), items: many(1) },
          0
        ),
        [ideas]: found({ items: many(51) }, 0),
      });

      const { keywords } = await service.keywordIdeas('Meal Prep', 'us');

      expect(keywords).toHaveLength(80);
      expect(keywords[0]).toMatchObject({ keyword: 'meal prep', volume: 3 });
      expect(
        [1, 50, 51, 79].map((index) => keywords[index].volume)
      ).toEqual([150, 101, 200, 172]);
    });

    it('keeps at most 80 rows', async () => {
      const many = (from: number) =>
        Array.from({ length: 50 }, (_, i) => row(`k${from + i}`, from + i));
      route({
        [suggestions]: found({ items: many(1) }, 0),
        [ideas]: found({ items: many(51) }, 0),
      });

      const { keywords } = await service.keywordIdeas('k', 'us');

      expect(keywords).toHaveLength(80);
      expect([keywords[0].volume, keywords[79].volume]).toEqual([50, 71]);
    });

    it.each([
      ['the items are null', { items: null }, 20000, 'Ok.'],
      ['there are no search results', null, 40102, 'No Search Results.'],
    ])('returns no rows when %s', async (_, result, code, message) => {
      const nothing = () =>
        reply(
          envelope({
            status_code: code,
            status_message: message,
            cost: 0.012,
            result: result && [result],
          })
        );
      route({ [suggestions]: nothing, [ideas]: nothing });

      expect(await service.keywordIdeas('zzz', 'us')).toEqual({
        keywords: [],
        cost: 0.024,
      });
    });

    it('keeps the rows of one source when the other fails', async () => {
      route({
        [suggestions]: () =>
          reply(
            envelope({
              status_code: 50000,
              status_message: 'Internal Error.',
              cost: 0.012,
            })
          ),
        [ideas]: found({ items: [row('planner', 10)] }, 0.013),
      });

      const { keywords, cost } = await service.keywordIdeas('plan', 'us');

      expect(keywords.map((p) => p.keyword)).toEqual(['planner']);
      expect(cost).toBeCloseTo(0.025);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['has no rows', { items: [] }],
      ['has only rows nobody searches', { items: [row('nobody', 0)] }],
    ])(
      'throws, not finds nothing, when one source fails and the other %s',
      async (_, result) => {
        route({
          [suggestions]: () =>
            reply(
              envelope({
                status_code: 50000,
                status_message: 'Internal Error.',
                cost: 0.012,
              })
            ),
          [ideas]: found(result, 0.013),
        });

        await expect(
          service.keywordIdeas('plan', 'us')
        ).rejects.toMatchObject({ cost: 0.025 });
      }
    );

    it('throws with what was billed when both fail, and asks once each', async () => {
      route({
        [suggestions]: () =>
          reply(
            envelope({
              status_code: 40501,
              status_message: 'Invalid Field.',
              cost: 0.012,
            })
          ),
        [ideas]: () => Promise.reject(new Error('socket hang up')),
      });

      await expect(service.keywordIdeas('plan', 'us')).rejects.toMatchObject({
        cost: 0.012,
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  describe('googleResults', () => {
    const organic = (
      position: number,
      url: string,
      extra: object = {}
    ) => ({
      type: 'organic',
      rank_group: position,
      rank_absolute: position + 1,
      domain: new URL(url).hostname,
      title: `Page ${position}`,
      url,
      ...extra,
    });

    it('asks for 30 desktop results, redirect links left as they are', async () => {
      route({ [serp]: found({ items: [] }, 0.008) });
      const timeout = jest.spyOn(AbortSignal, 'timeout');

      await service.googleResults('c++ 100%', 'de');

      expect(fetchMock.mock.calls[0][0]).toBe(
        'https://api.dataforseo.com/v3/serp/google/organic/live/advanced'
      );
      expect(bodyFor(serp)).toEqual({
        keyword: 'c%2B%2B 100%25',
        location_code: 2276,
        language_code: 'de',
        device: 'desktop',
        os: 'windows',
        depth: 30,
      });
      expect(timeout.mock.calls).toEqual([[50000]]);
      timeout.mockRestore();
    });

    it('returns the organic results down to position 30', async () => {
      route({
        [serp]: found(
          {
            items: [
              { type: 'ai_overview', rank_group: 1 },
              { type: 'paid', rank_group: 1, url: 'https://ads.example/' },
              organic(2, 'https://blog.acme.com/post'),
              organic(1, 'https://www.rival.io/'),
              organic(30, 'https://last.example/'),
              organic(31, 'https://too-deep.example/'),
            ],
          },
          0.008
        ),
      });

      const { results, cost } = await service.googleResults('tool', 'us');

      expect(cost).toBe(0.008);
      expect(results).toEqual([
        {
          position: 2,
          domain: 'blog.acme.com',
          url: 'https://blog.acme.com/post',
          title: 'Page 2',
        },
        {
          position: 1,
          domain: 'rival.io',
          url: 'https://www.rival.io/',
          title: 'Page 1',
        },
        {
          position: 30,
          domain: 'last.example',
          url: 'https://last.example/',
          title: 'Page 30',
        },
      ]);
    });

    it('reads the site of an unresolved Google redirect from its breadcrumb', async () => {
      const wrapped = (position: number, breadcrumb: string) =>
        organic(position, 'https://google.com/goto?url=CAES', { breadcrumb });
      route({
        [serp]: found(
          {
            items: [
              wrapped(1, 'https://www.acme.com \u203a pricing'),
              wrapped(2, '230+ comments'),
            ],
          },
          0.008
        ),
      });

      expect((await service.googleResults('tool', 'us')).results).toEqual([
        { position: 1, domain: 'acme.com', url: null, title: 'Page 1' },
        { position: 2, domain: null, url: null, title: 'Page 2' },
      ]);
    });

    it('reads a page with no results as an empty one', async () => {
      route({
        [serp]: () =>
          reply(
            envelope({
              status_code: 40102,
              status_message: 'No Search Results.',
              cost: 0.004,
              result: null,
            })
          ),
      });

      expect(await service.googleResults('qqqq', 'us')).toEqual({
        results: [],
        cost: 0.004,
      });
    });

    it.each([
      [
        'the task failed',
        envelope({ status_code: 40101, cost: 0.004, result: null }),
        200,
        { code: 40101, cost: 0.004 },
      ],
      [
        'no results page came back',
        envelope({ cost: 0.008, result: [{ items: null }] }),
        200,
        { code: 0, cost: 0.008 },
      ],
      [
        'the account is out of money',
        { status_code: 40200, status_message: 'Payment Required.' },
        402,
        { code: 402, cost: 0 },
      ],
    ])('throws when %s, without asking again', async (_, body, status, error) => {
      answer(body, status);

      await expect(service.googleResults('tool', 'us')).rejects.toMatchObject(
        error
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('youtubeTrends', () => {
    const lists = (data: unknown) =>
      answer(
        envelope({
          cost: 0.011,
          result: [{ items: [{ type: 'google_trends_queries_list', data }] }],
        })
      );

    it('asks for the searches around one word on YouTube, worldwide', async () => {
      lists({ top: [], rising: [] });

      expect(await service.youtubeTrends('  cook-ware, "easy"  ', '30')).toEqual({
        rising: [],
        top: [],
        cost: 0.011,
      });
      expect(fetchMock.mock.calls[0][0]).toBe(
        'https://api.dataforseo.com/v3/keywords_data/google_trends/explore/live'
      );
      expect(sent()).toEqual([
        {
          keywords: ['cook ware easy'],
          type: 'youtube',
          time_range: 'past_30_days',
          item_types: ['google_trends_queries_list'],
        },
      ]);
    });

    it('reads both lists, most growth first, and skips broken rows', async () => {
      lists({
        top: [{ query: 'tennis serve', value: 100 }, { value: 3 }],
        rising: [
          { query: 'serve toss', value: 90 },
          { query: 'kick serve', value: 41250 },
          { query: null, value: 70 },
          { query: 'no number', value: null },
        ],
      });

      expect(await service.youtubeTrends('tennis serve', '365', 'th')).toEqual({
        rising: [
          { query: 'kick serve', growth: 41250 },
          { query: 'serve toss', growth: 90 },
        ],
        top: ['tennis serve'],
        cost: 0.011,
      });
      expect(sent()[0]).toMatchObject({
        time_range: 'past_12_months',
        location_code: 2764,
        language_code: 'th',
      });
    });

    it('takes a niche without lists as empty, and no result as a failure', async () => {
      answer(envelope({ result: [{ items: null }] }));
      expect(await service.youtubeTrends('tiny', '90')).toMatchObject({
        rising: [],
        top: [],
      });

      answer(envelope({ result: null }));
      await expect(service.youtubeTrends('tiny', '90')).rejects.toThrow('no trends');
    });
  });
});
