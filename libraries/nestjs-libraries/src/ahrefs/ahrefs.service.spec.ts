import { AhrefsError, AhrefsService } from './ahrefs.service';

const reply = (body: unknown, status = 200) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
  });

const rated = (...targets: unknown[]) => ({
  domain_rating: { license: 'https://license.example', targets },
});

describe('AhrefsService', () => {
  const env = process.env;
  const realFetch = global.fetch;
  let fetchMock: jest.Mock;
  let warn: jest.SpyInstance;
  const service = new AhrefsService();

  beforeEach(() => {
    process.env = { ...env, AHREFS_API_KEY: 'key-1' };
    delete process.env.AHREFS_URL;
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env = env;
    global.fetch = realFetch;
    jest.restoreAllMocks();
  });

  const answer = (body: unknown, status?: number) =>
    fetchMock.mockImplementation(async () => reply(body, status));

  const ratings = async (...domains: string[]) =>
    Object.fromEntries(await service.domainRatings(domains));

  it('is set up only with a key', () => {
    expect(service.enabled()).toBe(true);
    process.env.AHREFS_API_KEY = '';
    expect(service.enabled()).toBe(false);
    delete process.env.AHREFS_API_KEY;
    expect(service.enabled()).toBe(false);
  });

  it('asks about every domain in one call and returns their ratings', async () => {
    answer(
      rated(
        { target: 'one.example', domain_rating: 12.3 },
        { target: 'two.example', domain_rating: 0 }
      )
    );

    expect(await ratings('one.example', 'two.example')).toEqual({
      'one.example': 12.3,
      // a website nobody links to is a real zero
      'two.example': 0,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.ahrefs.com/v3/public/domain-rating-free');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer key-1');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init.body)).toEqual({
      targets: ['one.example', 'two.example'],
      version: 'dr3',
    });
  });

  it('uses another host when one is set', async () => {
    process.env.AHREFS_URL = 'http://127.0.0.1:9999';
    answer(rated());

    await service.domainRatings(['one.example']);

    expect(fetchMock.mock.calls[0][0]).toBe(
      'http://127.0.0.1:9999/v3/public/domain-rating-free'
    );
  });

  it.each([
    'https://one.example/',
    'www.one.example',
    'ONE.example',
    'one.example/',
  ])('matches a domain the answer writes as %s', async (target) => {
    answer(rated({ target, domain_rating: 7 }));

    expect(await ratings('one.example')).toEqual({ 'one.example': 7 });
  });

  // the shape is only in their docs, so the number may well come as text
  it.each([
    ['12.3', 12.3],
    ['0', 0],
    ['100', 100],
  ])('reads a rating written as the text %s', async (text, rating) => {
    answer(rated({ target: 'one.example', domain_rating: text }));

    expect(await ratings('one.example')).toEqual({ 'one.example': rating });
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    ['a word', 'twelve'],
    ['empty text', ''],
    ['a number with more around it', '12abc'],
    ['a number in another notation', '1e1'],
    ['text above a hundred', '101'],
    ['below zero', -1],
    ['above a hundred', 101],
    ['a list', [12]],
    ['a nested object', { value: 12 }],
  ])(
    'has no number when the rating is %s, and says so without naming anything',
    async (_, domain_rating) => {
      answer(
        rated(
          { target: 'one.example', domain_rating },
          { target: 'two.example', domain_rating: 5 }
        )
      );

      expect(await ratings('one.example', 'two.example')).toEqual({
        'two.example': 5,
      });
      expect(warn).toHaveBeenCalledTimes(1);
      const [said] = warn.mock.calls[0];
      expect(said).toContain('1 of 2 entries');
      expect(said).not.toContain('key-1');
      expect(said).not.toContain('example');
    }
  );

  it.each([
    ['null', { target: 'one.example', domain_rating: null }],
    ['nothing', { target: 'one.example' }],
  ])(
    'takes a rating of %s as no number, which is not odd',
    async (_, item) => {
      answer(rated(item, { target: 'two.example', domain_rating: 5 }));

      expect(await ratings('one.example', 'two.example')).toEqual({
        'two.example': 5,
      });
      expect(warn).not.toHaveBeenCalled();
    }
  );

  it.each([
    ['no entries', rated()],
    ['other names for the fields', rated({ domain: 'one.example', dr: 5 })],
    ['other websites', rated({ target: 'other.example' })],
  ])('says so when the answer has %s and none that was asked about', async (_, body) => {
    answer(body);

    expect(await ratings('one.example')).toEqual({});
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('0 of 1 websites');
  });

  it('says nothing when one website is left out and another came', async () => {
    answer(rated({ target: 'two.example', domain_rating: 5 }));

    await ratings('one.example', 'two.example');

    expect(warn).not.toHaveBeenCalled();
  });

  it('has no number for a domain the answer leaves out, and takes none it was not asked about', async () => {
    answer(
      rated(
        { target: 'other.example', domain_rating: 50 },
        { domain_rating: 60 },
        null,
        'one.example'
      )
    );

    expect(await ratings('one.example')).toEqual({});
  });

  it.each([
    ['not JSON', 'Service unavailable'],
    ['empty', {}],
    ['without targets', { domain_rating: {} }],
    ['with targets that are not a list', { domain_rating: { targets: {} } }],
    ['null', 'null'],
  ])('fails an answer that is %s', async (_, body) => {
    answer(body);

    await expect(service.domainRatings(['one.example'])).rejects.toMatchObject({
      name: 'AhrefsError',
      status: 200,
    });
  });

  it.each([400, 401, 403, 429, 500, 503])(
    'fails with the status of an HTTP %s',
    async (status) => {
      answer({ error: 'no' }, status);

      const failed = service.domainRatings(['one.example']);

      await expect(failed).rejects.toBeInstanceOf(AhrefsError);
      await expect(failed).rejects.toMatchObject({ status });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  );

  it.each([
    ['a number of seconds', '120', 120],
    ['a date', 'Sat, 02 Jan 2027 10:05:00 GMT', 300],
    ['a date gone by', 'Fri, 01 Jan 2027 10:00:00 GMT', undefined],
    ['nothing that says when', 'soon', undefined],
    ['nothing', undefined, undefined],
  ])(
    'tells how long to wait when Retry-After is %s',
    async (_, header, seconds) => {
      jest.useFakeTimers({ now: new Date('2027-01-02T10:00:00Z') });
      fetchMock.mockResolvedValue(
        new Response('slow down', {
          status: 429,
          headers: header === undefined ? {} : { 'retry-after': header },
        })
      );

      await expect(
        service.domainRatings(['one.example'])
      ).rejects.toMatchObject({ status: 429, retryAfter: seconds });
      jest.useRealTimers();
    }
  );

  it('fails with status 0 when nothing comes back in time', async () => {
    fetchMock.mockRejectedValue(
      Object.assign(new Error('The operation was aborted'), {
        name: 'TimeoutError',
      })
    );

    await expect(service.domainRatings(['one.example'])).rejects.toMatchObject({
      name: 'AhrefsError',
      status: 0,
    });
  });

  it('never puts the key in an error', async () => {
    fetchMock.mockRejectedValue(new TypeError('Bearer key-1 is not a header'));

    await expect(
      service.domainRatings(['one.example'])
    ).rejects.not.toHaveProperty('message', expect.stringContaining('key-1'));
  });
});
