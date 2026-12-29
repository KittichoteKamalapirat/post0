import 'reflect-metadata';
import { SEO_AUDIT_KINDS } from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { seoAuditReport } from './seo.audit.findings';
import type { SeoAuditPageFacts } from './seo.audit.page';

const HOME = 'https://shop.example/';
const url = (path: string) => new URL(path, HOME).href;

const row = (
  path: string,
  content: Partial<NonNullable<SeoAuditPageFacts['content']>> = {},
  facts: Partial<SeoAuditPageFacts> = {}
) => ({
  url: url(path),
  facts: {
    finalUrl: url(path),
    hops: 0,
    status: 200,
    content: {
      title: `Title of ${path}`,
      description: `About ${path}`,
      headings: 1,
      words: 300,
      canonical: '',
      noindex: false,
      imagesWithoutAlt: 0,
      lang: 'en',
      links: [] as string[],
      ...content,
    },
    ...facts,
  } as SeoAuditPageFacts,
});

const bare = (path: string, facts: Partial<SeoAuditPageFacts>) => ({
  url: url(path),
  facts: {
    finalUrl: url(path),
    hops: 0,
    status: 404,
    ...facts,
  } as SeoAuditPageFacts,
});

const home = (links: string[] = [], content = {}) =>
  row('/', { links: links.map(url), ...content });

const report = (
  rows: { url: string; facts: SeoAuditPageFacts }[],
  over: Partial<Parameters<typeof seoAuditReport>[0]> = {}
) =>
  seoAuditReport({
    home: HOME,
    rows,
    sitemap: { state: 'read', urls: rows.map((p) => p.facts.finalUrl) },
    linksDone: true,
    limit: null,
    blocked: 0,
    ...over,
  });

const kinds = (result: ReturnType<typeof report>, path: string) =>
  (result.findings.get(url(path)) || []).map((p) => p.kind).sort();
const issue = (result: ReturnType<typeof report>, kind: string) =>
  result.report.issues.find((p) => p.kind === kind);

describe('seoAuditReport', () => {
  it('finds nothing wrong with a site that is in order', () => {
    const result = report([home(['/about']), row('/about')]);

    expect(result.score).toBe(100);
    expect(result.report.pages).toEqual({
      total: 2,
      problem: 0,
      warning: 0,
      fine: 2,
    });
    expect(result.report.issues).toEqual([]);
  });

  it('lists what is missing or wrong on a page', () => {
    const result = report([
      home(['/a', '/b']),
      row('/a', {
        title: '',
        description: '',
        headings: 0,
        words: 12,
        noindex: true,
        imagesWithoutAlt: 3,
        lang: '',
      }),
      row('/b', { title: 'x'.repeat(61), headings: 2, words: 60 }),
    ]);

    expect(kinds(result, '/a')).toEqual([
      'description_missing',
      'heading_missing',
      'images_alt',
      'language_missing',
      'noindex',
      'text_none',
      'title_missing',
    ]);
    expect(kinds(result, '/b')).toEqual([
      'heading_many',
      'text_little',
      'title_long',
    ]);
    expect(issue(result, 'images_alt')!.pages).toEqual([
      { url: url('/a'), detail: '3 images' },
    ]);
  });

  it('says a title or description is shared only between pages that can show in search', () => {
    const same = { title: 'Shoes', description: 'We sell shoes' };
    const result = report([
      home(['/a', '/b', '/hidden', '/copy']),
      row('/a', same),
      row('/b', { ...same, title: 'SHOES' }),
      row('/hidden', { ...same, noindex: true }),
      row('/copy', { ...same, canonical: url('/a') }),
    ]);

    expect(issue(result, 'title_duplicate')!.pages.map((p) => p.url)).toEqual([
      url('/a'),
      url('/b'),
    ]);
    expect(
      issue(result, 'description_duplicate')!.pages.map((p) => p.url)
    ).toEqual([url('/a'), url('/b')]);
  });

  it('tells a canonical on another website from one on another page', () => {
    const result = report([
      home(['/away', '/other', '/self']),
      row('/away', { canonical: 'https://elsewhere.example/away' }),
      row('/other', { canonical: url('/') }),
      // www, http, a trailing slash and tracking words are the same page
      row('/self', {
        canonical: 'http://www.shop.example/self/?utm_source=x',
      }),
    ]);

    expect(issue(result, 'canonical_site')!.pages).toEqual([
      { url: url('/away'), detail: 'https://elsewhere.example/away' },
    ]);
    expect(issue(result, 'canonical_page')!.pages).toEqual([
      { url: url('/other'), detail: url('/') },
    ]);
  });

  it('takes a subdomain of the website for the same website', () => {
    const result = report([
      home(['/up', '/lookalike']),
      row('/up', { canonical: 'https://blog.shop.example/up' }),
      row('/lookalike', { canonical: 'https://notshop.example/' }),
      // and the other way round
      {
        url: 'https://blog.shop.example/down',
        facts: {
          ...row('/down', { canonical: url('/down') }).facts,
          finalUrl: 'https://blog.shop.example/down',
        },
      },
    ]);

    expect(issue(result, 'canonical_site')!.pages).toEqual([
      { url: url('/lookalike'), detail: 'https://notshop.example/' },
    ]);
    expect(issue(result, 'canonical_page')!.pages.map((p) => p.detail)).toEqual(
      ['https://blog.shop.example/up', url('/down')]
    );
  });

  it('reports a page that does not load, and the pages that link to it', () => {
    const result = report([
      home(['/gone', '/broken', '/slow', '/closed', '/busy']),
      bare('/gone', { status: 404 }),
      bare('/broken', { status: 500 }),
      bare('/slow', { status: null, failure: 'timeout' }),
      bare('/closed', { status: 403 }),
      bare('/busy', { status: 429 }),
    ]);

    expect(issue(result, 'not_loading')!.pages).toEqual([
      { url: url('/gone'), detail: `Error 404. Linked from ${HOME}` },
      { url: url('/broken'), detail: `Error 500. Linked from ${HOME}` },
      { url: url('/slow'), detail: `No answer in time. Linked from ${HOME}` },
    ]);
    expect(issue(result, 'broken_links')!.pages).toEqual([
      { url: HOME, detail: `${url('/gone')}, ${url('/broken')}` },
    ]);
    // a page behind a password, or one that asked us to slow down, is not a
    // broken link
    expect(kinds(result, '/closed')).toEqual(['closed']);
    expect(kinds(result, '/busy')).toEqual(['busy']);
  });

  it('lists a page it could not check, and takes nothing for it', () => {
    const result = report([
      home(['/unread']),
      bare('/unread', { status: null, failure: 'robots' }),
    ]);

    expect(kinds(result, '/unread')).toEqual(['not_checked']);
    expect(issue(result, 'broken_links')).toBeUndefined();
    expect(issue(result, 'not_loading')).toBeUndefined();
    expect(result.score).toBe(100);
    // it was not read, so it is not counted as read
    expect(result.report.pages).toEqual({
      total: 1,
      problem: 0,
      warning: 0,
      fine: 1,
    });
  });

  it('takes nothing for a page that was busy, and calls no link to it broken', () => {
    const result = report([
      home(['/busy', '/down']),
      bare('/busy', { status: 429 }),
      bare('/down', { status: 503 }),
    ]);

    expect(kinds(result, '/busy')).toEqual(['busy']);
    expect(kinds(result, '/down')).toEqual(['busy']);
    expect(issue(result, 'broken_links')).toBeUndefined();
    expect(result.score).toBe(100);
    expect(result.report.pages.total).toBe(1);
  });

  it('does not say a page that refused us is closed to visitors', () => {
    expect(SEO_AUDIT_KINDS.closed.title).toBe('We were refused this page');
    expect(SEO_AUDIT_KINDS.closed.severity).toBe('warning');
  });

  it('reports redirects that go round or take two steps', () => {
    const result = report([
      home(['/loop', '/old', '/one']),
      bare('/loop', { status: null, failure: 'loop' }),
      row('/old', {}, { finalUrl: url('/new'), hops: 2 }),
      row('/one', {}, { finalUrl: url('/first'), hops: 1 }),
      // ends on a page already read, so only the redirect is new
      bare('/older', {
        finalUrl: url('/new'),
        hops: 3,
        status: 200,
        alias: true,
      }),
    ]);

    expect(kinds(result, '/loop')).toEqual(['redirect_loop']);
    expect(issue(result, 'redirect_chain')!.pages).toEqual([
      { url: url('/new'), detail: `2 redirects from ${url('/old')}` },
      { url: url('/older'), detail: `3 redirects from ${url('/older')}` },
    ]);
  });

  it('takes points once for a circle, however many steps it has', () => {
    const result = report([
      home(['/loop']),
      bare('/loop', { status: null, failure: 'loop', hops: 2 }),
    ]);

    expect(kinds(result, '/loop')).toEqual(['redirect_loop']);
  });

  it('does not call a long chain a circle', () => {
    const result = report([
      home(['/far']),
      bare('/far', { status: null, failure: 'redirects', hops: 10 }),
    ]);

    expect(result.findings.get(url('/far'))).toEqual([
      {
        kind: 'redirect_chain',
        detail: `More than 10 redirects from ${url('/far')}, so we stopped`,
      },
    ]);
    // nothing says the page at the end is broken
    expect(issue(result, 'broken_links')).toBeUndefined();
  });

  it('leaves a redirect to a page already read out of the pages', () => {
    const result = report([
      home(['/about', '/about-us']),
      row('/about'),
      bare('/about-us', {
        finalUrl: url('/about'),
        hops: 1,
        status: 200,
        alias: true,
      }),
    ]);

    expect(result.report.pages.total).toBe(2);
  });

  it('says which pages only the sitemap knows, once every link was followed', () => {
    const rows = [home(['/about']), row('/about'), row('/hidden')];

    expect(
      issue(report(rows), 'sitemap_unlinked')!.pages.map((p) => p.url)
    ).toEqual([url('/hidden')]);
    expect(
      issue(report(rows, { linksDone: false }), 'sitemap_unlinked')
    ).toBeUndefined();
  });

  it('follows a redirect when it works out what is reachable', () => {
    const result = report([
      home(['/old']),
      row(
        '/old',
        { links: [url('/deep')] },
        { finalUrl: url('/new'), hops: 1 }
      ),
      row('/deep'),
    ]);

    expect(issue(result, 'sitemap_unlinked')).toBeUndefined();
  });

  const unlinked = (result: ReturnType<typeof report>) =>
    issue(result, 'sitemap_unlinked')?.pages.map((p) => p.url) ?? [];

  it('counts a link from any page it read, the sitemap pages included', () => {
    // the menu of the home page is built with JavaScript, so it has no links
    const result = report([
      home(),
      row('/blog', { links: [url('/blog/one'), url('/blog/two')] }),
      row('/blog/one'),
      row('/blog/two'),
    ]);

    expect(unlinked(result)).toEqual([url('/blog')]);
    expect(SEO_AUDIT_KINDS.sitemap_unlinked.title).toBe(
      'In your sitemap, but no other page we read links to it'
    );
  });

  it('does not count a page that links only to itself', () => {
    const result = report([
      home(),
      // "#top" is a link to the page it is on
      row('/alone', { links: [url('/alone'), url('/alone/')] }),
    ]);

    expect(unlinked(result)).toEqual([url('/alone')]);
  });

  it('says which pages the sitemap leaves out, when the whole sitemap was read', () => {
    const rows = [
      home(['/about', '/hidden']),
      row('/about'),
      row('/hidden', { noindex: true }),
    ];
    const listing = { state: 'read' as const, urls: [HOME] };

    expect(
      issue(report(rows, { sitemap: listing }), 'sitemap_missing_page')!.pages
    ).toEqual([{ url: url('/about') }]);
    expect(
      issue(
        report(rows, { sitemap: { ...listing, state: 'partial' } }),
        'sitemap_missing_page'
      )
    ).toBeUndefined();
  });

  it('takes nothing from a filtered view that names itself as the original', () => {
    const view = url('/shoes?color=red');
    const result = report(
      [
        home(['/shoes', '/shoes?color=red']),
        row('/shoes'),
        row('/shoes?color=red', { canonical: view }),
      ],
      { sitemap: { state: 'read', urls: [HOME, url('/shoes')] } }
    );

    expect(kinds(result, '/shoes?color=red')).toEqual([]);
    expect(result.score).toBe(100);
  });

  it('says a site has no sitemap once, without blaming a page', () => {
    const result = report([home()], {
      sitemap: { state: 'none', urls: [] },
    });

    expect(issue(result, 'sitemap_none')).toEqual({
      kind: 'sitemap_none',
      pages: [],
    });
    expect(result.score).toBe(100);
    expect(result.report.sitemap).toBe('none');
  });

  it('takes 30 points a problem and 10 a warning from each page and averages them', () => {
    const result = report([
      // 100 - 30 - 10
      home(['/a'], { title: '', description: '' }),
      // 100
      row('/a'),
    ]);

    expect(result.score).toBe(80);
    expect(result.report.pages).toEqual({
      total: 2,
      problem: 1,
      warning: 0,
      fine: 1,
    });
  });

  it('never scores a page below zero', () => {
    const result = report([
      home(['/x'], {
        title: '',
        words: 0,
        canonical: 'https://elsewhere.example/',
        description: '',
        headings: 0,
        lang: '',
      }),
    ]);

    expect(result.score).toBe(0);
  });

  it('puts problems first, then what touches the most pages', () => {
    const result = report([
      home(['/a', '/b'], { lang: '' }),
      row('/a', { lang: '', title: '' }),
      row('/b', { description: '' }),
    ]);

    expect(result.report.issues.map((p) => p.kind)).toEqual([
      'title_missing',
      'language_missing',
      'description_missing',
    ]);
  });
});
