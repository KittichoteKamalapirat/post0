import { DataforseoService } from './dataforseo.service';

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

    it('does not try again after a timeout, which may be billed', async () => {
      fetchMock.mockRejectedValue(
        Object.assign(new Error('timed out'), { name: 'TimeoutError' })
      );

      await expect(service.post('/v3/x/task_post', {})).rejects.toMatchObject({
        code: 0,
        cost: 0,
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
      // cut at a space, so no half word is taken for a name
      expect(await long(`${'a '.repeat(9999)}Acmeride`)).toBe(
        'a '.repeat(9999).trim()
      );
      // and never through a character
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
});
