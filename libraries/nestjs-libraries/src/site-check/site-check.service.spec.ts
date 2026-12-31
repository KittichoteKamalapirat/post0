import { SiteCheckService } from './site-check.service';
import { readPage } from './site-check.page';
import { isAllowed, readRobots } from './site-check.robots';

const store = new Map<string, any>();
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    get: async (key: string) => store.get(key),
    set: async (key: string, value: string) => store.set(key, value),
    incr: async (key: string) => {
      store.set(key, (store.get(key) ?? 0) + 1);
      return store.get(key);
    },
    expire: async () => 1,
  },
}));

const PAGE = `<!doctype html><html><head><title>Acme &amp; Co</title>
<meta name="description" content="Boots for hills.">
<script type="application/ld+json">{"@graph":[{"@type":"Organization"},{"@type":["WebSite"]}]}</script>
<script>var words = "never <b>counted</b>";</script></head>
<body><nav>Menu</nav><h1>Boots <b>for</b> hills</h1><p>${'word '.repeat(
  120
)}</p></body></html>`;

type Answer = { status?: number; type?: string; body?: string; to?: string };
const site = (answer: (url: URL, headers: any) => Answer | undefined) =>
  jest.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
    const found = answer(new URL(String(input)), init!.headers);
    if (!found) {
      return new Response('', { status: 404 });
    }
    return new Response(found.body ?? '', {
      status: found.status ?? (found.to ? 301 : 200),
      headers: {
        'content-type': found.type ?? 'text/html',
        ...(found.to ? { location: found.to } : {}),
      },
    });
  });

const check = async (address: string) => new SiteCheckService().check(address);
const point = (result: any, id: string) =>
  result.checks.find((item: any) => item.id === id);

beforeEach(() => store.clear());
afterEach(() => jest.restoreAllMocks());

describe('site check', () => {
  it('gives a site that does everything 100', async () => {
    site(({ pathname }) =>
      pathname === '/robots.txt'
        ? { type: 'text/plain', body: 'Sitemap: https://acme.com/map.xml' }
        : pathname === '/map.xml'
        ? { type: 'text/xml', body: '<urlset ></urlset>' }
        : pathname === '/'
        ? { body: PAGE }
        : undefined
    );
    const result = await check(' acme.com/?utm=1#top ');

    expect(result.score).toBe(100);
    expect(result.checks.reduce((sum, item) => sum + item.max, 0)).toBe(100);
    expect(result.checks.every((item) => !item.fix)).toBe(true);
    expect(result.prompt).toBeNull();
    expect(result.verdict).toBe('AI can read this acme.com page.');
    expect(result.seen).toMatchObject({
      title: 'Acme & Co',
      description: 'Boots for hills.',
      heading: 'Boots for hills',
      words: 124,
    });
    expect(result.seen.text).not.toContain('Menu');
    expect(result.seen.text).not.toContain('counted');
  });

  it('names the assistants robots.txt keeps out, and leaves training alone', async () => {
    site(({ pathname }) =>
      pathname === '/robots.txt'
        ? {
            body: 'User-agent: GPTBot\nDisallow: /\n\nUser-agent: OAI-SearchBot\nDisallow: /',
          }
        : pathname === '/'
        ? { body: PAGE }
        : undefined
    );
    const result = await check('acme.com');

    expect(
      result.assistants.filter((a) => !a.allowed).map((a) => a.id)
    ).toEqual(['chatgpt']);
    expect(result.verdict).toBe('acme.com asks ChatGPT to stay out.');
    expect(result.prompt).toContain('OAI-SearchBot');
    expect(result.prompt).not.toContain('Boots');
    expect(point(result, 'robots')).toMatchObject({ points: 24, max: 30 });
    expect(point(result, 'robots').code).toBe(
      'User-agent: OAI-SearchBot\nAllow: /'
    );
  });

  it('finds an empty JavaScript page', async () => {
    site(({ pathname }) =>
      pathname === '/'
        ? {
            body: '<title>App</title><div id="root"></div><script src="a.js"></script>',
          }
        : undefined
    );
    const result = await check('acme.com');
    const text = point(result, 'text');
    expect(result.verdict).toBe(
      'Most AI apps see no text on this acme.com page.'
    );

    expect(text).toMatchObject({ status: 'fail', points: 0 });
    expect(text.fix).toContain('JavaScript');
  });

  it('says almost when a page has a few words', async () => {
    site(({ pathname }) =>
      pathname === '/' ? { body: '<p>Loading your boots</p>' } : undefined
    );
    expect((await check('acme.com')).verdict).toBe(
      'Most AI apps see almost no text on this acme.com page.'
    );
  });

  it('notices a server that turns AI crawlers away', async () => {
    site(({ pathname }, headers) =>
      pathname !== '/'
        ? undefined
        : headers['user-agent'].includes('PerplexityBot')
        ? { status: 403 }
        : { body: PAGE }
    );
    const result = await check('acme.com');
    expect(result.verdict).toBe('acme.com may turn some AI apps away.');
    expect(point(result, 'server')).toMatchObject({
      status: 'warn',
      found: expect.stringContaining('PerplexityBot'),
    });
  });

  it.each([
    ['max-image-preview:none, index', 'pass'],
    ['noindex, follow', 'fail'],
    ['none', 'fail'],
  ])('reads the robots meta tag "%s"', async (content, status) => {
    site(({ pathname }) =>
      pathname === '/'
        ? { body: `<meta name="robots" content="${content}">${PAGE}` }
        : undefined
    );
    expect(point(await check('acme.com'), 'noindex').status).toBe(status);
  });

  it.each([
    ['', 'pass'],
    ['<link rel="canonical" href="/">', 'pass'],
    ['<link rel="canonical" href="https://www.acme.com/">', 'pass'],
    ['<link rel="canonical" href="https://">', 'pass'],
    ['<link rel="canonical" href="https://m.acme.com/">', 'pass'],
    ['<link rel="canonical" href="about:blank">', 'pass'],
    ['<link rel="canonical" href="https://notacme.com/">', 'fail'],
    ['<link rel="canonical" href="https://staging.acme.dev/">', 'fail'],
  ])('reads the official address %s', async (link, status) => {
    site(({ pathname }) =>
      pathname === '/' ? { body: `${link}${PAGE}` } : undefined
    );
    expect(point(await check('acme.com'), 'canonical').status).toBe(status);
  });

  it.each([
    'http://127.0.0.1',
    'http://2130706433',
    'https://[::1]',
    'localhost',
    'https://user:pass@acme.com',
    'https://acme.com:8080',
    'ftp://acme.com',
    'not a site',
  ])('refuses the address %s without a request', async (address) => {
    const fetched = site(() => ({ body: PAGE }));
    await expect(check(address)).rejects.toMatchObject({ status: 400 });
    expect(fetched).not.toHaveBeenCalled();
  });

  it('does not call a server open that never answers AI crawlers', async () => {
    jest.spyOn(global, 'fetch').mockImplementation(async (_, init: any) => {
      if (init.headers['user-agent'].includes('testing access')) {
        throw new Error('dropped');
      }
      return new Response(PAGE, { headers: { 'content-type': 'text/html' } });
    });
    expect(point(await check('acme.com'), 'server').status).toBe('warn');
  });

  it('keeps the network guard on when a self-hoster turned it off', async () => {
    process.env.DISABLE_SSRF_PROTECTION = 'true';
    const fetched = site(() => ({ body: PAGE }));
    await check('acme.com');
    delete process.env.DISABLE_SSRF_PROTECTION;
    expect(fetched.mock.calls.every(([, init]: any) => init.dispatcher)).toBe(
      true
    );
  });

  it('counts visits for the site a redirect ends at', async () => {
    site(({ hostname }) =>
      hostname === 'victim.com' ? { body: PAGE } : { to: 'https://victim.com/' }
    );
    store.set('siteChecks:victim.com', 60);
    await expect(check('one.evil.com')).rejects.toMatchObject({ status: 429 });
  });

  it('counts each app in a store by itself', async () => {
    site(() => ({ body: PAGE }));
    store.set('siteChecks:apps.apple.com', 60);
    store.set('siteChecks:apps.apple.com/app/id1', 60);
    const service = new SiteCheckService();
    await expect(service.visit('apps.apple.com/app/id1')).rejects.toMatchObject(
      { status: 429 }
    );
    await service.visit('apps.apple.com/app/id2');
  });

  it('never follows a redirect to an IP address', async () => {
    const fetched = site(() => ({ to: 'http://169.254.169.254/latest' }));
    await expect(check('acme.com')).rejects.toMatchObject({ status: 422 });
    expect(
      fetched.mock.calls.some(([url]) => String(url).includes('169.254'))
    ).toBe(false);
  });

  it('visits a site once for two checks in a row, and stops after 60 in an hour', async () => {
    const fetched = site(() => ({ body: PAGE }));
    await check('acme.com');
    const visits = fetched.mock.calls.length;
    await check('https://acme.com/');
    expect(fetched.mock.calls.length).toBe(visits);

    store.set('siteChecks:acme.com', 60);
    await expect(check('acme.com/other')).rejects.toMatchObject({
      status: 429,
    });
  });
});

describe('robots.txt', () => {
  const allowed = (text: string, bot: string, path = '/') =>
    isAllowed(readRobots(text), bot, path);

  it('uses the rules for * only when the bot is not named', () => {
    const text =
      'User-agent: *\nDisallow: /\n\nUser-agent: Googlebot\nUser-agent: Bingbot\nDisallow:';
    expect(allowed(text, 'PerplexityBot')).toBe(false);
    expect(allowed(text, 'Bingbot')).toBe(true);
  });

  it('lets the longest rule win, and allow on a tie', () => {
    const text = 'User-agent: *\nDisallow: /a\nAllow: /a/b\nDisallow: /a/b';
    expect(allowed(text, 'Bingbot', '/a/b/c')).toBe(true);
    expect(allowed(text, 'Bingbot', '/a/c')).toBe(false);
  });

  it('ignores a version after the name', () => {
    expect(
      allowed('User-agent: OAI-SearchBot/1.4\nDisallow: /', 'OAI-SearchBot')
    ).toBe(false);
  });

  it('matches a path written with accents', () => {
    const text = 'User-agent: *\nDisallow: /café/';
    expect(allowed(text, 'Bingbot', '/caf%c3%a9/menu')).toBe(false);
    expect(allowed(text, 'Bingbot', '/cafe/menu')).toBe(true);
  });

  it('stays quick on thousands of rules and a long path', () => {
    const started = Date.now();
    allowed(
      `User-agent: *\n${'Disallow: /*aab\n'.repeat(32000)}`,
      'Bingbot',
      `/${'a'.repeat(15000)}`
    );
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('reads * and $', () => {
    const text = 'User-agent: *\nDisallow: /*/x*.pdf$\nDisallow: /only$';
    expect(allowed(text, 'Bingbot', '/a/x1.pdf')).toBe(false);
    expect(allowed(text, 'Bingbot', '/a/x1.pdf2')).toBe(true);
    expect(allowed(text, 'Bingbot', '/only')).toBe(false);
    expect(allowed(text, 'Bingbot', '/only/this')).toBe(true);
  });
});

describe('page reader', () => {
  it('counts words in a language without spaces', () => {
    const page = readPage(Buffer.from('<p>สวัสดีครับยินดีต้อนรับ</p>'), null);
    expect(page.words).toBeGreaterThan(2);
  });

  it.each([
    [
      'open tags that pile up',
      Array.from({ length: 60000 }, (_, i) => `<b id=${i}>`).join('') +
        '<p>x'.repeat(200000),
    ],
    [
      'nested headings',
      '<h1>'.repeat(5000) + 'word '.repeat(200000) + '</h1>'.repeat(5000),
    ],
    [
      'one tag with endless attributes',
      `<p ${Array.from({ length: 200000 }, (_, i) => i).join(' ')}>`,
    ],
    [
      'many tags full of attributes',
      `<p ${Array.from({ length: 290 }, (_, i) => i).join(' ')}>`.repeat(1500),
    ],
  ])('stays quick on %s', (_, page) => {
    const started = Date.now();
    readPage(Buffer.from(page), null);
    expect(Date.now() - started).toBeLessThan(3000);
  });

  it('reads tags that share a name with an object member', () => {
    const page = readPage(
      Buffer.from('<constructor>one</constructor> two'),
      null
    );
    expect(page.words).toBe(2);
  });

  it('reads a page the same way however it is cut into pieces', () => {
    const text = 'Tom &amp; <b>Jerry</b> &lt;3 <!-- no --> <i>é</i>. ';
    const page = readPage(Buffer.from(`<p>${text.repeat(400)}</p>`), null);
    expect(page.words).toBe(400 * 4);
    expect(page.excerpt.startsWith('Tom & Jerry <3 é.')).toBe(true);
  });
});
