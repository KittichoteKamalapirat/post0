import 'reflect-metadata';
import dns from 'node:dns';
import {
  createServer,
  IncomingMessage,
  Server,
  ServerResponse,
} from 'node:http';
import { gzipSync } from 'node:zlib';
import { ssrfSafeDispatcher } from '@post0/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import { SeoAuditCrawler, SeoAuditRow } from './seo.audit.crawler';

type Answer = {
  status?: number;
  type?: string;
  headers?: Record<string, string>;
  body?: string | Buffer;
  // accepts the request and never answers it
  hang?: boolean;
};

const HOME = 'https://shop.fixture.test/';
const at = (path: string) => new URL(path, HOME).href;

const html = (body: string, head = '<title>Shoes</title>', lang = 'en') => ({
  body: `<!doctype html><html lang="${lang}"><head>${head}</head><body>${body}</body></html>`,
});
const links = (...paths: string[]) =>
  paths.map((path) => `<a href="${path}">more</a>`).join(' ');
const moved = (location: string, status = 301) => ({
  status,
  headers: { location },
});

// every address as "host/path?query", the site under test by default
let pages: Record<string, Answer>;
let asked: string[];
let dispatchers: unknown[];
let agents: string[];
// hosts where nothing answers
let silent: string[];
let server: Server;
let port: number;

const serve = (answers: Record<string, Answer>) => {
  pages = Object.fromEntries(
    Object.entries(answers).map(([path, answer]) => [
      path.startsWith('/') ? `shop.fixture.test${path}` : path,
      answer,
    ])
  );
};

const answer = (req: IncomingMessage, res: ServerResponse) => {
  const found = pages[`${req.headers['x-host']}${req.url}`] ?? {
    status: 404,
    body: 'not here',
  };
  if (found.hang) {
    return;
  }
  res.writeHead(found.status ?? 200, {
    'content-type': found.type ?? 'text/html; charset=utf-8',
    ...found.headers,
  });
  res.end(found.body ?? '');
};

const realFetch = global.fetch;

// The names of the fixture do not exist, so what the crawler asks for is sent
// to the local server, after checking it asked through the safe connection
const fakeNames = () =>
  jest.spyOn(global, 'fetch').mockImplementation((input: any, init: any) => {
    const url = new URL(String(input));
    asked.push(url.href);
    dispatchers.push(init.dispatcher);
    agents.push(init.headers['user-agent']);
    if (silent.includes(url.host)) {
      return Promise.reject(new TypeError('nothing there'));
    }
    return realFetch(`http://127.0.0.1:${port}${url.pathname}${url.search}`, {
      redirect: init.redirect,
      signal: init.signal,
      headers: { ...init.headers, 'x-host': url.host },
    });
  });

const crawl = async (
  over: Partial<Parameters<SeoAuditCrawler['crawl']>[1]> = {}
) => {
  const written: SeoAuditRow[] = [];
  const result = await new SeoAuditCrawler().crawl(new URL(HOME), {
    maxPages: 50,
    onPage: async (row) => {
      written.push(row);
      return true;
    },
    // no pause between requests, there is nobody to be gentle with
    gapMs: 0,
    ...over,
  });
  return { result, written };
};

const read = async (over: Parameters<typeof crawl>[0] = {}) => {
  const { result, written } = await crawl(over);
  if (!('rows' in result)) {
    throw new Error(JSON.stringify(result));
  }
  return { ...result, written };
};

const paths = (rows: SeoAuditRow[]) =>
  rows.map((p) => p.url.replace(HOME, '/'));

beforeAll(async () => {
  server = createServer(answer);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  port = (server.address() as { port: number }).port;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
});
beforeEach(() => {
  asked = [];
  dispatchers = [];
  agents = [];
  silent = [];
  fakeNames();
});
afterEach(() => jest.restoreAllMocks());

describe('SeoAuditCrawler', () => {
  // /r7 moves to /r6 and so on down to /r0, which is a page
  const chain = (length: number) =>
    Object.fromEntries([
      ...Array.from({ length }, (_, i) => [`/r${i + 1}`, moved(`/r${i}`)]),
      ['/r0', html('the end')],
    ]);

  it('follows the links of the website breadth first, each address once', async () => {
    serve({
      '/': html(
        links(
          '/a',
          '/b#top',
          '/b?utm_source=x',
          'https://elsewhere.test/out',
          'mailto:me@shop.fixture.test',
          'javascript:void(0)',
          'ftp://shop.fixture.test/file',
          '/photo.jpg',
          '/cdn-cgi/l/email-protection'
        )
      ),
      '/a': html(links('/c', '/', '/b')),
      '/b': html(links('/c')),
      '/c': html('the end'),
    });

    const { rows, limit, linksDone, home } = await read();

    expect(paths(rows)).toEqual(['/', '/a', '/b', '/c']);
    expect(home).toBe(HOME);
    expect(limit).toBeNull();
    expect(linksDone).toBe(true);
    expect(rows[0].facts.content!.links).toEqual([at('/a'), at('/b')]);
    expect(asked.filter((p) => !/robots|sitemap/.test(p))).toEqual([
      HOME,
      at('/a'),
      at('/b'),
      at('/c'),
    ]);
  });

  it('asks everything through the connection that refuses private addresses, by name', async () => {
    serve({ '/': html(links('/a')), '/a': html('a') });

    await read();

    expect(dispatchers.length).toBeGreaterThan(3);
    expect(dispatchers.every((p) => p === ssrfSafeDispatcher)).toBe(true);
    expect(agents.every((p) => p.includes('Post0SiteCheck/1.0'))).toBe(true);
  });

  it('keeps what a visitor without JavaScript finds on a page', async () => {
    serve({
      '/': html(
        `<h1>Running shoes</h1><p>${'soft light shoes '.repeat(40)}</p>
         <img src="a.png"><img src="b.png" alt=""><img src="c.png" alt="c">
         <noscript><img src="pixel.gif"></noscript>
         <template><a href="/never">x</a><img src="d.png"></template>
         <script>document.write('<a href="/also-never">x</a>')</script>`,
        `<title>Shoes</title><meta name="description" content="We sell shoes">
         <link rel="canonical" href="/home"><base href="/">`,
        'th'
      ),
    });

    const { rows } = await read();

    expect(rows[0].facts).toEqual({
      finalUrl: HOME,
      hops: 0,
      status: 200,
      content: {
        title: 'Shoes',
        description: 'We sell shoes',
        headings: 1,
        words: expect.any(Number),
        canonical: at('/home'),
        noindex: false,
        imagesWithoutAlt: 1,
        lang: 'th',
        links: [],
      },
    });
    expect(rows[0].facts.content!.words).toBeGreaterThan(100);
  });

  it('reads links of a page that names its encoding only in the page', async () => {
    serve({
      '/': {
        type: 'text/html',
        body: Buffer.from(
          '<meta charset="iso-8859-1"><title>Caf\u00e9</title><a href="/caf\u00e9">more</a>',
          'latin1'
        ),
      },
      '/caf%C3%A9': html('coffee'),
    });

    const { rows } = await read();

    expect(rows[0].facts.content!.title).toBe('Caf\u00e9');
    expect(rows[0].facts.content!.links).toEqual([at('/caf%C3%A9')]);
    expect(rows[1].facts).toMatchObject({ status: 200 });
  });

  it('never cuts an emoji in half when it keeps the language of a page', async () => {
    serve({
      '/': html('hello', '<title>Hi</title>', `${'a'.repeat(39)}\u{1F600}`),
    });

    const { rows } = await read();

    // the database refuses half of an emoji
    expect(rows[0].facts.content!.lang).toBe('a'.repeat(39));
  });

  it('sees noindex in the header as well as in the page', async () => {
    serve({
      '/': html(links('/a', '/b')),
      '/a': { ...html('a'), headers: { 'x-robots-tag': 'noindex' } },
      '/b': html('b', '<meta name="robots" content="none">'),
    });

    const { rows } = await read();

    expect(rows.map((p) => p.facts.content!.noindex)).toEqual([
      false,
      true,
      true,
    ]);
  });

  it.each([
    ['otherbot: noindex', false],
    ['otherbot: noindex, nofollow', false],
    ['noindex', true],
    ['max-snippet: -1, noindex', true],
    ['googlebot: noindex', true],
    ['otherbot: nofollow, googlebot: noindex', true],
    ['unavailable_after: 25 Jun 2030 15:00:00 PST', false],
  ])('reads "X-Robots-Tag: %s" as hidden: %s', async (value, noindex) => {
    serve({ '/': { ...html('a'), headers: { 'x-robots-tag': value } } });

    const { rows } = await read();

    expect(rows[0].facts.content!.noindex).toBe(noindex);
  });

  it.each([
    [
      'only a picture with alt text',
      '<h1><img src="a.png" alt="Acme"></h1>',
      1,
    ],
    ['only a picture without one', '<h1><img src="a.png" alt=""></h1>', 0],
    ['text and a picture', '<h1><img src="a.png" alt="x"> Acme</h1>', 1],
    ['nothing', '<h1> </h1>', 0],
  ])('counts a main heading that holds %s', async (_, body, headings) => {
    serve({ '/': html(body) });

    const { rows } = await read();

    expect(rows[0].facts.content!.headings).toBe(headings);
  });

  it('asks for a page whose address looks like a script, and goes by what comes back', async () => {
    serve({
      '/': html(links('/learn/node.js', '/app.js', '/photo.jpg', '/a.pdf')),
      '/learn/node.js': html(links('/learn/next')),
      '/learn/next': html('next'),
      '/app.js': { type: 'application/javascript', body: 'alert(1)' },
    });

    const { rows } = await read();

    expect(paths(rows)).toEqual(['/', '/learn/node.js', '/learn/next']);
    expect(asked).toContain(at('/app.js'));
    expect(asked.some((p) => /photo\.jpg|a\.pdf/.test(p))).toBe(false);
  });

  it.each([
    [
      'https://shop.fixture.test:8443/',
      /to shop\.fixture\.test:8443, an address we do not check/,
    ],
    ['http://10.0.0.1/', /to 10\.0\.0\.1, an address we do not check/],
  ])('says where the home page led when it is %s', async (to, message) => {
    serve({ '/': moved(to) });

    const { result } = await crawl();

    expect(result).toEqual({ refused: expect.stringMatching(message) });
  });

  it('stops at the page limit', async () => {
    serve({
      '/': html(links('/a', '/b', '/c', '/d')),
      '/a': html('a'),
      '/b': html('b'),
      '/c': html('c'),
      '/d': html('d'),
    });

    const { rows, limit, linksDone } = await read({ maxPages: 3 });

    expect(paths(rows)).toEqual(['/', '/a', '/b']);
    expect(limit).toBe('pages');
    expect(linksDone).toBe(false);
    expect(asked).not.toContain(at('/c'));
  });

  it('says there was more even when one page is all it may read', async () => {
    serve({ '/': html(links('/a')), '/a': html('a') });

    const { rows, limit } = await read({ maxPages: 1 });

    expect(paths(rows)).toEqual(['/']);
    expect(limit).toBe('pages');
  });

  it('never asks for what robots.txt keeps it from', async () => {
    serve({
      '/robots.txt': {
        type: 'text/plain',
        body: 'User-agent: *\nDisallow: /nothing\n\nUser-agent: Post0SiteCheck\nDisallow: /private',
      },
      '/': html(links('/private/a', '/open', '/hop')),
      '/open': html('open'),
      '/hop': moved('/private/b'),
      '/private/a': html('secret'),
      '/private/b': html('secret'),
    });

    const { rows, blocked } = await read();

    expect(paths(rows)).toEqual(['/', '/open']);
    expect(blocked).toBe(2);
    expect(asked.some((p) => p.includes('/private'))).toBe(false);
  });

  it.each([
    [
      'a page robots.txt keeps it from may link on',
      {
        '/robots.txt': {
          type: 'text/plain',
          body: 'User-agent: *\nDisallow: /hub',
        },
      },
      '<a href="/hub">hub</a>',
    ],
    [
      'a page refused it',
      { '/hub': { status: 403 } },
      '<a href="/hub">hub</a>',
    ],
    [
      'a page has more links than it keeps',
      {},
      Array.from({ length: 501 }, (_, i) => `<a href="/p${i}">x</a>`).join(''),
    ],
    [
      'a page is longer than it reads',
      {},
      '<p>word word word</p>'.repeat(120000),
    ],
  ])('cannot say what nothing links to when %s', async (_, answers, body) => {
    serve({ '/': html(body), ...(answers as Record<string, Answer>) });

    const { linksDone } = await read({ maxPages: 600 });

    expect(linksDone).toBe(false);
  });

  it.each([
    [
      'robots.txt fails',
      { '/robots.txt': { status: 500 }, '/': html('a') },
      /robots\.txt/,
    ],
    [
      'robots.txt keeps it out',
      {
        '/robots.txt': {
          type: 'text/plain',
          body: 'User-agent: *\nDisallow: /',
        },
        '/': html('a'),
      },
      /asks us not to read it/,
    ],
    ['the home page is gone', {}, /error 404/],
    [
      'the website turns it away',
      { '/': { status: 403 } },
      /turned our checker away \(error 403\)/,
    ],
    [
      'the home page leads elsewhere',
      { '/': moved('https://other.test/') },
      /sends visitors to other\.test\. Check that website instead/,
    ],
    [
      'the home page is a file',
      { '/': { type: 'application/pdf', body: '%PDF' } },
      /not a web page/,
    ],
    [
      'the home page goes in circles',
      { '/': moved('/a'), '/a': moved('/') },
      /redirects in a circle/,
    ],
  ])('reads nothing when %s', async (_, answers, message) => {
    serve(answers as Record<string, Answer>);

    const { result, written } = await crawl();

    expect(result).toEqual({ refused: expect.stringMatching(message) });
    expect(written).toEqual([]);
    expect(asked.some((p) => p.includes('other.test'))).toBe(false);
  });

  it('says so when the home page redirects too many times to follow', async () => {
    serve({ ...chain(12), '/': moved('/r12') });

    const { result } = await crawl();

    expect(result).toEqual({
      refused: expect.stringMatching(/redirects more than 10 times/),
    });
  });

  const WWW = 'www.shop.fixture.test';
  const onWww = (path: string) => `https://${WWW}${path}`;

  it('reports a link to a host that does not answer as a page that does not load', async () => {
    silent = [WWW];
    serve({ '/': html(links(onWww('/x'))) });

    const { rows, blocked } = await read();

    expect(rows[1].facts).toEqual({
      finalUrl: onWww('/x'),
      hops: 0,
      status: null,
      failure: 'unreachable',
    });
    expect(blocked).toBe(0);
    expect(asked).not.toContain(onWww('/x'));
  });

  it('does not say robots.txt asked anything when it fails on the www address', async () => {
    serve({
      '/': html(links(onWww('/x'))),
      [`${WWW}/robots.txt`]: { status: 500 },
      [`${WWW}/x`]: html('x'),
    });

    const { rows, blocked, linksDone } = await read();

    expect(rows[1].facts).toEqual({
      finalUrl: onWww('/x'),
      hops: 0,
      status: null,
      failure: 'robots',
    });
    expect(blocked).toBe(0);
    expect(linksDone).toBe(false);
    // a website whose rules cannot be read is left alone
    expect(asked).not.toContain(onWww('/x'));
  });

  it.each([
    [
      'the www address cannot show its robots.txt',
      { [`${WWW}/robots.txt`]: { status: 503 }, '/': moved(onWww('/')) },
      [],
      /sends visitors to www\.shop\.fixture\.test, where we could not read robots\.txt/,
    ],
    [
      'the www address does not answer',
      { '/': moved(onWww('/')) },
      [WWW],
      /sends visitors to www\.shop\.fixture\.test, which did not answer/,
    ],
    [
      'robots.txt says to slow down',
      { '/robots.txt': { status: 429 } },
      [],
      /asked us to slow down/,
    ],
  ])(
    'says what really happened when %s',
    async (_, answers, hosts, message) => {
      silent = hosts as string[];
      serve(answers as Record<string, Answer>);

      const { result } = await crawl();

      expect(result).toEqual({ refused: expect.stringMatching(message) });
    }
  );

  it('does not follow robots.txt to a bare address', async () => {
    serve({
      '/robots.txt': moved('http://169.254.169.254/latest/meta-data'),
      '/': html('home'),
    });

    const { result } = await crawl();

    expect(result).toEqual({
      refused: expect.stringMatching(/robots\.txt/),
    });
    expect(asked).toEqual([at('/robots.txt')]);
  });

  const inner = () => asked.filter((p) => /\/p\d+$/.test(p));
  const many = (answers: (id: number) => Answer) => {
    const ids = Array.from({ length: 12 }, (_, i) => i);
    serve({
      '/': html(links(...ids.map((id) => `/p${id}`))),
      ...Object.fromEntries(ids.map((id) => [`/p${id}`, answers(id)])),
    });
  };

  it.each([429, 503])(
    'stops soon when the website keeps answering %s',
    async (status) => {
      many(() => ({ status }));

      const { rows, limit, linksDone } = await read();

      expect(limit).toBe('busy');
      expect(linksDone).toBe(false);
      // 3 in a row, and the other one already on its way
      expect(inner()).toHaveLength(4);
      expect(rows).toHaveLength(5);
    }
  );

  it('carries on past a busy answer now and then', async () => {
    many((id) => (id % 3 ? html(`${id}`) : { status: 503 }));

    const { rows, limit } = await read();

    expect(rows).toHaveLength(13);
    expect(limit).toBeNull();
  });

  it('says the website was busy when the home page is', async () => {
    serve({ '/': { status: 503 } });

    const { result } = await crawl();

    expect(result).toEqual({
      refused: expect.stringMatching(/asked us to slow down \(error 503\)/),
    });
  });

  it('pauses between requests', async () => {
    serve({ '/': html(links('/a', '/b')), '/a': html('a'), '/b': html('b') });
    const at: number[] = [];
    const through = (global.fetch as jest.Mock).getMockImplementation()!;
    (global.fetch as jest.Mock).mockImplementation((input: any, init: any) => {
      at.push(Date.now());
      return through(input, init);
    });

    // the pause nobody asked to change
    await crawl({ gapMs: undefined });

    // robots.txt, the home page, the sitemap and two pages
    expect(at).toHaveLength(5);
    const gaps = at.slice(1).map((time, i) => time - at[i]);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(240);
  });

  it('reports a page that does not answer in time as slow, and goes on', async () => {
    const wait = AbortSignal.timeout.bind(AbortSignal);
    // the 8 seconds a page gets, made short
    jest
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation((ms) => wait(ms === 8000 ? 300 : ms));
    serve({
      '/': html(links('/slow', '/ok')),
      '/slow': { hang: true },
      '/ok': html('fine'),
    });

    const { rows, linksDone, limit } = await read();

    expect(rows.find((p) => p.url === at('/slow'))!.facts).toEqual({
      finalUrl: at('/slow'),
      hops: 0,
      status: null,
      failure: 'timeout',
    });
    expect(paths(rows)).toEqual(['/', '/slow', '/ok']);
    // what it links to is not known
    expect(linksDone).toBe(false);
    expect(limit).toBeNull();
  });

  it('records the status of a page that does not load', async () => {
    serve({
      '/': html(links('/gone', '/down')),
      '/down': { status: 500 },
    });

    const { rows, linksDone } = await read();

    expect(rows.slice(1).map((p) => p.facts)).toEqual([
      { finalUrl: at('/gone'), hops: 0, status: 404 },
      { finalUrl: at('/down'), hops: 0, status: 500 },
    ]);
    // a page that is down may have had links
    expect(linksDone).toBe(false);
  });

  it('follows redirects within the website and no further', async () => {
    serve({
      '/': html(links('/old', '/away', '/loop', '/new', '/inner')),
      '/old': moved('/older'),
      '/older': moved('https://www.shop.fixture.test/new', 302),
      'www.shop.fixture.test/new': html('new'),
      '/new': html('new without www'),
      '/away': moved('https://elsewhere.test/in'),
      '/loop': moved('/loop'),
      '/inner': moved('http://10.0.0.1/admin'),
    });

    const { rows } = await read();

    expect(paths(rows)).toEqual(['/', '/old', '/loop', '/new']);
    expect(rows[1].facts).toMatchObject({
      finalUrl: 'https://www.shop.fixture.test/new',
      hops: 2,
    });
    expect(rows[2].facts).toMatchObject({ status: null, failure: 'loop' });
    expect(asked.some((p) => /elsewhere\.test|10\.0\.0\.1/.test(p))).toBe(
      false
    );
  });

  it.each([
    [7, { finalUrl: at('/r0'), hops: 7, status: 200 }],
    [12, { status: null, failure: 'redirects' }],
  ])('calls a chain of %s redirects what it is', async (length, facts) => {
    serve({ ...chain(length), '/': html(links(`/r${length}`)) });

    const { rows } = await read();

    expect(rows[1].facts).toMatchObject(facts);
  });

  it('counts an address that leads to a page already read as the same page', async () => {
    serve({
      '/': html(links('/a', '/about-us')),
      '/a': html('a'),
      '/about-us': moved('/a'),
    });

    const { rows } = await read();

    expect(rows[2].facts).toEqual({
      finalUrl: at('/a'),
      hops: 1,
      status: 200,
      alias: true,
    });
  });

  it.each([
    ['the failed address comes first', ['/blog', '/blog/']],
    ['the page comes first', ['/blog/', '/blog']],
  ])('does not let a failed address stand for a page: %s', async (_, order) => {
    serve({
      '/': html(links(...order)),
      '/blog/': html(links('/blog/post')),
      '/blog/post': html('post'),
    });

    const { rows } = await read();

    const byPath = Object.fromEntries(
      rows.map((p) => [p.url.replace(HOME, '/'), p.facts])
    );
    expect(byPath['/blog']).toEqual({
      finalUrl: at('/blog'),
      hops: 0,
      status: 404,
    });
    expect(byPath['/blog/'].alias).toBeUndefined();
    expect(byPath['/blog/'].content!.links).toEqual([at('/blog/post')]);
    expect(byPath['/blog/post']).toBeDefined();
  });

  it('reads the sitemap, index and all, and visits what only it lists', async () => {
    serve({
      '/robots.txt': {
        type: 'text/plain',
        body: `Sitemap: ${at('/maps.xml')}`,
      },
      '/maps.xml': {
        type: 'application/xml',
        body: `<?xml version="1.0"?><sitemapindex><sitemap><loc>${at(
          '/one.xml'
        )}</loc></sitemap><sitemap><loc>https://elsewhere.test/two.xml</loc></sitemap></sitemapindex>`,
      },
      '/one.xml': {
        type: 'application/xml',
        body: `<urlset><url><loc>${HOME}</loc></url><url><loc><![CDATA[${at(
          '/hidden?b=2&a=1'
        )}]]></loc></url><url><loc>${at(
          '/linked'
        )}</loc></url><url><loc>https://elsewhere.test/x</loc></url></urlset>`,
      },
      '/': html(links('/linked')),
      '/linked': html('linked'),
      '/hidden?a=1&b=2': html('hidden'),
    });

    const { rows, sitemap } = await read();

    expect(paths(rows)).toEqual(['/', '/linked', '/hidden?a=1&b=2']);
    expect(sitemap).toEqual({
      // the file on another website is not read
      state: 'partial',
      urls: [HOME, at('/hidden?a=1&b=2'), at('/linked')],
    });
    expect(asked.some((p) => p.includes('elsewhere.test'))).toBe(false);
  });

  it('decodes the addresses of a sitemap', async () => {
    serve({
      '/sitemap.xml': {
        type: 'application/xml',
        body: `<urlset><url><loc>${at('/s?x=1')}&amp;y=2</loc></url></urlset>`,
      },
      '/': html('home'),
    });

    const { sitemap } = await read();

    expect(sitemap).toEqual({ state: 'read', urls: [at('/s?x=1&y=2')] });
  });

  it.each([
    ['there is none', {}, 'none'],
    [
      '/sitemap.xml answers with a web page',
      { '/sitemap.xml': html('not a sitemap') },
      'none',
    ],
    [
      'the one robots.txt names does not load',
      {
        '/robots.txt': {
          type: 'text/plain',
          body: `Sitemap: ${at('/gone.xml')}`,
        },
      },
      'unreadable',
    ],
    [
      'it is packed',
      {
        '/sitemap.xml': {
          type: 'application/gzip',
          body: gzipSync(`<urlset><loc>${HOME}</loc></urlset>`),
        },
      },
      'unreadable',
    ],
  ])('says what became of the sitemap when %s', async (_, answers, state) => {
    serve({ '/': html('home'), ...(answers as Record<string, Answer>) });

    const { sitemap } = await read();

    expect(sitemap).toEqual({ state, urls: [] });
  });

  it('gives up on addresses that only differ by what follows the question mark', async () => {
    serve({
      '/': html(links('/cal?m=1', '/cal?m=2', '/cal?m=3', '/cal?m=4')),
      '/cal?m=1': html('1'),
      '/cal?m=2': html('2'),
      '/cal?m=3': html('3'),
      '/cal?m=4': html('4'),
    });

    const { rows, linksDone, limit } = await read();

    expect(paths(rows)).toEqual(['/', '/cal?m=1', '/cal?m=2', '/cal?m=3']);
    expect(linksDone).toBe(false);
    // said, not left to look like the whole website
    expect(limit).toBe('variants');
  });

  const product = (id: number) => `/product.php?id=${id}`;
  const shop = (count: number) => {
    const ids = Array.from({ length: count }, (_, i) => i + 1);
    return {
      '/': html(links(...ids.map(product))),
      ...Object.fromEntries(ids.map((id) => [product(id), html(`${id}`)])),
    };
  };
  const listing = (...ids: number[]) => ({
    type: 'application/xml',
    body: `<urlset>${ids
      .map((id) => `<url><loc>${at(product(id))}</loc></url>`)
      .join('')}</urlset>`,
  });

  it('reads every such address the sitemap lists, on top of 3 others', async () => {
    serve({ ...shop(20), '/sitemap.xml': listing(5, 6, 7, 8, 9) });

    const { rows, limit } = await read();

    expect(paths(rows).sort()).toEqual(
      ['/', ...[1, 2, 3, 5, 6, 7, 8, 9].map(product)].sort()
    );
    expect(limit).toBe('variants');
  });

  it('says nothing was skipped when the sitemap lists all of them', async () => {
    serve({ ...shop(5), '/sitemap.xml': listing(1, 2, 3, 4, 5) });

    const { rows, limit } = await read();

    expect(rows).toHaveLength(6);
    expect(limit).toBeNull();
  });

  it('gives up on a path that keeps getting longer', async () => {
    const deep = (level: number) => `/${'d/'.repeat(level)}`;
    serve(
      Object.fromEntries(
        Array.from({ length: 20 }, (_, level) => [
          level ? deep(level) : '/',
          html(links(deep(level + 1))),
        ])
      )
    );

    const { rows, linksDone } = await read();

    // the home page and ten levels down
    expect(rows).toHaveLength(11);
    expect(linksDone).toBe(false);
  });

  it('reads no more than a set amount of a page, however it is packed', async () => {
    const huge = `<html><body>${'<p>word word word</p>'.repeat(400000)}${links(
      '/past-the-limit'
    )}</body></html>`;
    serve({
      '/': html(links('/huge', '/bomb')),
      '/huge': { body: huge },
      '/bomb': {
        headers: { 'content-encoding': 'gzip' },
        body: gzipSync(huge),
      },
    });

    const { rows } = await read();

    expect(paths(rows)).toEqual(['/', '/huge', '/bomb']);
    expect(asked).not.toContain(at('/past-the-limit'));
  });

  it('asks only for what an earlier try did not read', async () => {
    serve({
      '/': html(links('/a', '/b')),
      '/a': html(links('/c')),
      '/b': html('b'),
      '/c': html('c'),
    });
    const first = await read({ maxPages: 2 });
    asked = [];

    const { rows, written } = await read({ known: first.rows });

    expect(paths(rows)).toEqual(['/', '/a', '/b', '/c']);
    expect(paths(written)).toEqual(['/b', '/c']);
    expect(asked).not.toContain(HOME);
    expect(asked).not.toContain(at('/a'));
  });

  it('stops when it is told to', async () => {
    serve({ '/': html(links('/a', '/b', '/c')), '/a': html('a') });

    const result = await new SeoAuditCrawler().crawl(new URL(HOME), {
      maxPages: 50,
      onPage: async () => false,
    });

    expect(result).toEqual({ stopped: true });
    expect(asked).not.toContain(at('/a'));
  });

  it('stops when its time is up, without blaming the page it was reading', async () => {
    const time = new AbortController();
    serve({ '/': html(links('/a', '/b')), '/a': html('a'), '/b': html('b') });

    const { rows, limit, linksDone } = await read({
      until: time.signal,
      onPage: async () => {
        time.abort();
        return true;
      },
    });

    expect(paths(rows)).toEqual(['/']);
    expect(limit).toBe('time');
    expect(linksDone).toBe(false);
  });

  it('falls back to http when the website has no https', async () => {
    serve({ '/': html('home') });
    jest.restoreAllMocks();
    fakeNames();
    const through = (global.fetch as jest.Mock).getMockImplementation()!;
    (global.fetch as jest.Mock).mockImplementation((input: any, init: any) =>
      String(input).startsWith('https:')
        ? Promise.reject(new TypeError('no https'))
        : through(input, init)
    );

    const { home } = await read();

    expect(home).toBe('http://shop.fixture.test/');
  });

  it('does not connect to a name that points into a private network', async () => {
    jest.restoreAllMocks();
    const lookup = jest
      .spyOn(dns, 'lookup')
      .mockImplementation(((_: string, options: any, done: any) =>
        done(
          null,
          options.all ? [{ address: '10.0.0.5', family: 4 }] : '10.0.0.5',
          4
        )) as any);
    const started = Date.now();

    const result = await new SeoAuditCrawler().crawl(
      new URL('https://inside.fixture.test/'),
      { maxPages: 5, onPage: async () => true }
    );

    expect(lookup).toHaveBeenCalled();
    expect(result).toEqual({
      refused: expect.stringMatching(/robots\.txt|could not open/),
    });
    // refused at the lookup, not after waiting for a machine that is not there
    expect(Date.now() - started).toBeLessThan(3000);
  });
});
