import net from 'node:net';
import { Injectable } from '@nestjs/common';
import {
  SEO_AUDIT_VERSIONS,
  SeoAuditReport,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { ssrfSafeDispatcher } from '@post0/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import {
  isPlainWebUrl,
  readPublicUrl,
} from '@post0/nestjs-libraries/integrations/social/public-link';
import { readPage } from '@post0/nestjs-libraries/site-check/site-check.page';
import {
  isAllowed,
  readRobots,
  Robots,
} from '@post0/nestjs-libraries/site-check/site-check.robots';
import {
  auditUrl,
  decodePage,
  isBusy,
  isSameSite,
  pageKey,
  readLinks,
  SeoAuditContent,
  SeoAuditPageFacts,
} from './seo.audit.page';

// Reads a whole website for an audit: the links from the home page first, then
// what only the sitemap lists. It introduces itself as the one page check does
const USER_AGENT =
  'Mozilla/5.0 (compatible; Post0SiteCheck/1.0; +https://post0.ai/tools/ai-readiness-checker)';
// robots.txt names are read up to their first digit, so rules for
// Post0SiteCheck arrive under this
const ROBOTS_AGENT = 'post';
const PAGE_ACCEPT = 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1';

const PAGE_TIMEOUT_MS = 8000;
const BUDGET_MS = 4 * 60_000;
const CONCURRENCY = 2;
// between the starts of two requests: at most 4 a second reach one website
const GAP_MS = 250;
// busy answers in a row before the website is left alone
const BUSY_IN_A_ROW = 3;
const MAX_REDIRECTS = 10;
const MAX_PAGE_BYTES = 2 * 1024 * 1024;
const MAX_ROBOTS_BYTES = 512 * 1024;
const MAX_SITEMAP_BYTES = 2 * 1024 * 1024;
const MAX_SITEMAPS = 10;
const MAX_SITEMAP_URLS = 500;
// Against addresses that never end: clicks from the home page, links kept from
// one page and requests for each page wanted, and SEO_AUDIT_VERSIONS
const MAX_DEPTH = 10;
const MAX_LINKS = 500;
const TRIES_PER_PAGE = 3;

// Files that are never a page, and Cloudflare's own helper addresses, are not
// asked for. Everything else is, and counts when HTML comes back. ".js" is not
// listed: pages are named that way too, as /learn/node.js
const NOT_A_PAGE =
  /^\/cdn-cgi\/|\.(jpe?g|png|gif|webp|avif|svg|ico|css|json|xml|pdf|zip|gz|mp[34]|mov|webm|wav|woff2?|ttf|eot|txt|rss|atom|docx?|xlsx?|pptx?|csv|dmg|exe|apk)$/i;

const UNOPENED =
  'We could not open this website. Check the address and try again.';
const NO_ROBOTS =
  "We could not read this website's robots.txt, so we left the website alone. It should answer, or say it is not there.";
const KEPT_OUT = "This website's robots.txt asks us not to read it.";
const slowDown = (status: number) =>
  `This website was busy or asked us to slow down (error ${status}). Please try again later.`;

export type SeoAuditRow = { url: string; facts: SeoAuditPageFacts };

export type SeoAuditCrawl =
  | { refused: string }
  // onPage said to stop
  | { stopped: true }
  | {
      home: string;
      rows: SeoAuditRow[];
      sitemap: { state: SeoAuditReport['sitemap']; urls: string[] };
      linksDone: boolean;
      limit: SeoAuditReport['limit'];
      blocked: number;
    };

type Response = NonNullable<Awaited<ReturnType<typeof readPublicUrl>>>;
type Kept = { kind: 'offsite'; to: URL } | { kind: 'blocked' };
// why no robots.txt could be had: nothing answered, or what answered cannot be
// relied on, and then a crawler stays away until it works
type Down = {
  failure: 'timeout' | 'unreachable' | 'robots';
  status?: number;
};
type Opened =
  | Kept
  | {
      kind: 'answer';
      url: URL;
      hops: number;
      response?: Response;
      failure?: SeoAuditPageFacts['failure'];
    };
type Visit =
  | Kept
  // not a web page
  | { kind: 'skip' }
  | { kind: 'page'; facts: SeoAuditPageFacts };
type May = (url: URL) => Promise<Kept | Down | undefined>;
// what every request of one crawl shares: when to give up, and its turn
type Pace = { until: AbortSignal; turn: () => Promise<void> };

const decodeXml = (text: string) =>
  text.replace(/&(amp|lt|gt|quot|apos|#x?[0-9a-f]{1,6});/gi, (all, name) => {
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[
      name.toLowerCase() as 'amp'
    ];
    if (named) {
      return named;
    }
    const code = Number(name.replace('#', '0').replace(/^0(\d)/, '$1'));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });

// X-Robots-Tag, where "otherbot: noindex" is a rule for that crawler alone.
// Unnamed rules and those for the two big search engines hide a page
const hiddenByHeader = (value: string) => {
  let agent = '';
  return value.split(',').some((part) => {
    const named = /^\s*([\w-]+)\s*:(.*)$/.exec(part);
    let rule = part;
    if (named && !/^(unavailable_after|max-[a-z-]+)$/i.test(named[1])) {
      agent = named[1].toLowerCase();
      rule = named[2];
    }
    return (
      ['', 'googlebot', 'bingbot'].includes(agent) &&
      /^\s*(noindex|none)\s*$/i.test(rule)
    );
  });
};

const readContent = (
  url: URL,
  response: Response,
  site: URL
): SeoAuditContent => {
  // decoded once, so that both readers see the same text
  const html = decodePage(response.body, response.headers.get('content-type'));
  const page = readPage(Buffer.from(html), 'text/html; charset=utf-8');
  const found = readLinks(html);
  const base = (found.base && auditUrl(found.base, url)) || url;
  const links = new Set<string>();
  let linksCut = found.cut || response.body.length >= MAX_PAGE_BYTES;
  for (const href of found.hrefs) {
    const link = auditUrl(href, base);
    if (link && isSameSite(link, site) && !NOT_A_PAGE.test(link.pathname)) {
      if (links.size >= MAX_LINKS && !links.has(link.href)) {
        linksCut = true;
        break;
      }
      links.add(link.href);
    }
  }
  return {
    title: page.title ?? '',
    description: page.description ?? '',
    headings: page.headings.length + found.pictureHeadings,
    words: page.words,
    canonical: (page.canonical && auditUrl(page.canonical, base)?.href) || '',
    noindex:
      /(^|[\s,:])noindex\b|(^|,)\s*none\s*(,|$)/i.test(page.robots) ||
      hiddenByHeader(response.headers.get('x-robots-tag') ?? ''),
    imagesWithoutAlt: found.imagesWithoutAlt,
    lang: found.lang,
    links: [...links],
    ...(linksCut ? { linksCut } : {}),
  };
};

// why nothing can be read, from what the home page did
const refusal = (visit: Visit | undefined, home: URL) => {
  if (visit?.kind === 'offsite') {
    const { to } = visit;
    // a port, a bare number or the like is nothing to check in its place
    return isPlainWebUrl(to) && !net.isIP(to.hostname) && !isSameSite(to, home)
      ? `${home.hostname} sends visitors to ${to.hostname}. Check that website instead.`
      : `${home.hostname} sends visitors to ${
          to.host || to.protocol
        }, an address we do not check.`;
  }
  if (visit?.kind === 'blocked') {
    return KEPT_OUT;
  }
  if (visit?.kind === 'skip') {
    return 'The home page is not a web page we can read.';
  }
  const status = visit?.facts.status;
  if (!status) {
    const failure = visit?.facts.failure;
    if (failure === 'loop') {
      return 'The home page redirects in a circle.';
    }
    if (failure === 'redirects') {
      return `The home page redirects more than ${MAX_REDIRECTS} times.`;
    }
    const { hostname } = new URL(visit?.facts.finalUrl ?? home);
    if (failure === 'robots') {
      return `${home.hostname} sends visitors to ${hostname}, where we could not read robots.txt, so we left it alone.`;
    }
    return hostname === home.hostname
      ? UNOPENED
      : `${home.hostname} sends visitors to ${hostname}, which did not answer.`;
  }
  if (isBusy(status)) {
    return slowDown(status);
  }
  if (status === 401 || status === 403) {
    return `This website turned our checker away (error ${status}). It may be blocking tools like ours.`;
  }
  return status >= 400
    ? `The home page answered with error ${status}.`
    : undefined;
};

@Injectable()
export class SeoAuditCrawler {
  // Every file and page is asked for here: each address on the way is checked
  // first, and nothing goes to a private network. Undefined: time is up
  private async open(
    start: URL,
    {
      may,
      until,
      turn,
      maxBytes,
      accept,
    }: Pace & { may: May; maxBytes: number; accept: string }
  ): Promise<Opened | undefined> {
    let url = start;
    const passed = new Set<string>();
    for (let hops = 0; hops <= MAX_REDIRECTS; hops++) {
      // a bare IP address skips the name lookup that refuses private networks
      if (
        !isPlainWebUrl(url) ||
        net.isIP(url.hostname.replace(/^\[|\]$/g, ''))
      ) {
        return { kind: 'offsite', to: url };
      }
      const kept = await may(url);
      if (kept && 'failure' in kept) {
        return { kind: 'answer', url, hops, failure: kept.failure };
      }
      if (kept) {
        return kept;
      }
      passed.add(url.href);
      await turn();
      const timeout = AbortSignal.timeout(PAGE_TIMEOUT_MS);
      const response = await readPublicUrl(url, {
        signal: AbortSignal.any([until, timeout]),
        maxBytes,
        accept,
        userAgent: USER_AGENT,
        // whoever asks gets the text back, so this stays on even where
        // DISABLE_SSRF_PROTECTION lets an owner reach a private network
        dispatcher: ssrfSafeDispatcher,
      });
      if (until.aborted) {
        return undefined;
      }
      if (!response) {
        return {
          kind: 'answer',
          url,
          hops,
          failure: timeout.aborted ? 'timeout' : 'unreachable',
        };
      }
      const location = response.headers.get('location');
      if (response.status < 300 || response.status >= 400 || !location) {
        return { kind: 'answer', url, hops, response };
      }
      let next: URL;
      try {
        next = new URL(location, url);
      } catch {
        return { kind: 'answer', url, hops, failure: 'unreachable' };
      }
      next.hash = '';
      if (passed.has(next.href)) {
        return { kind: 'answer', url, hops: hops + 1, failure: 'loop' };
      }
      url = next;
    }
    return { kind: 'answer', url, hops: MAX_REDIRECTS, failure: 'redirects' };
  }

  private async robots(origin: string, pace: Pace): Promise<Robots | Down> {
    const opened = await this.open(new URL('/robots.txt', origin), {
      ...pace,
      may: async () => undefined,
      maxBytes: MAX_ROBOTS_BYTES,
      accept: 'text/plain,*/*',
    });
    if (opened?.kind !== 'answer') {
      return { failure: 'robots' };
    }
    const { response, failure } = opened;
    if (!response) {
      return failure === 'timeout' || failure === 'unreachable'
        ? { failure }
        : { failure: 'robots' };
    }
    if (response.status >= 500 || response.status === 429) {
      return { failure: 'robots', status: response.status };
    }
    return readRobots(
      response.status === 200 ? response.body.toString('utf8') : ''
    );
  }

  private async visit(
    url: URL,
    site: URL,
    may: May,
    pace: Pace
  ): Promise<Visit | undefined> {
    const opened = await this.open(url, {
      ...pace,
      may,
      maxBytes: MAX_PAGE_BYTES,
      accept: PAGE_ACCEPT,
    });
    if (!opened) {
      return undefined;
    }
    if (opened.kind !== 'answer') {
      return opened;
    }
    const { response, hops, failure } = opened;
    const finalUrl = auditUrl(opened.url.href)?.href ?? opened.url.href;
    if (!response) {
      return { kind: 'page', facts: { finalUrl, hops, status: null, failure } };
    }
    const { status } = response;
    if (status >= 400) {
      return { kind: 'page', facts: { finalUrl, hops, status } };
    }
    const type = response.headers.get('content-type');
    if (
      status >= 300 ||
      (type && !/^\s*(text\/html|application\/xhtml)/i.test(type))
    ) {
      return { kind: 'skip' };
    }
    return {
      kind: 'page',
      facts: {
        finalUrl,
        hops,
        status,
        content: readContent(opened.url, response, site),
      },
    };
  }

  private async sitemap(listed: string[], home: URL, may: May, pace: Pace) {
    const files = listed.length ? [...listed] : ['/sitemap.xml'];
    const urls = new Set<string>();
    let read = 0;
    let failed = 0;
    let cut = false;
    for (let index = 0; index < files.length; index++) {
      if (index >= MAX_SITEMAPS) {
        cut = true;
        break;
      }
      // the /sitemap.xml we guess at may well not be there
      const guessed = !listed.length && !index;
      const address = auditUrl(files[index], home);
      if (!address) {
        failed += 1;
        continue;
      }
      const opened = await this.open(address, {
        ...pace,
        may,
        maxBytes: MAX_SITEMAP_BYTES,
        accept: 'application/xml,text/xml,*/*',
      });
      if (!opened) {
        cut = true;
        break;
      }
      const response = opened.kind === 'answer' ? opened.response : undefined;
      if (response?.status !== 200) {
        failed += guessed && [404, 410].includes(response?.status ?? 0) ? 0 : 1;
        continue;
      }
      // a packed file is left packed: what it would open to is not bounded
      if (response.body[0] === 0x1f && response.body[1] === 0x8b) {
        failed += 1;
        continue;
      }
      const text = response.body.toString('utf8');
      const root = /<(urlset|sitemapindex)[\s>]/i.exec(text)?.[1].toLowerCase();
      if (!root) {
        // many websites answer every unknown address with a page
        failed += guessed ? 0 : 1;
        continue;
      }
      read += 1;
      cut ||= response.body.length >= MAX_SITEMAP_BYTES;
      for (const [, loc] of text.matchAll(
        /<loc>\s*(?:<!\[CDATA\[\s*)?([^<\]\s]+)/gi
      )) {
        if (root === 'sitemapindex') {
          files.push(decodeXml(loc));
          continue;
        }
        const url = auditUrl(decodeXml(loc));
        if (url && isSameSite(url, home) && !NOT_A_PAGE.test(url.pathname)) {
          if (urls.size >= MAX_SITEMAP_URLS) {
            cut = true;
            break;
          }
          urls.add(url.href);
        }
      }
    }
    const state: SeoAuditReport['sitemap'] = read
      ? failed || cut
        ? 'partial'
        : 'read'
      : failed || cut
      ? 'unreadable'
      : 'none';
    return { state, urls: [...urls] };
  }

  // `known` is what an earlier try already read, it is not asked for again.
  // `onPage` keeps each new row and `goOn` is asked before each batch: false
  // from either stops. `signal` aborts what is in flight
  async crawl(
    start: URL,
    {
      maxPages,
      known = [],
      onPage,
      goOn,
      signal,
      until = AbortSignal.timeout(BUDGET_MS),
      gapMs = GAP_MS,
    }: {
      maxPages: number;
      known?: SeoAuditRow[];
      onPage: (row: SeoAuditRow) => Promise<boolean>;
      goOn?: () => Promise<boolean>;
      signal?: AbortSignal;
      until?: AbortSignal;
      gapMs?: number;
    }
  ): Promise<SeoAuditCrawl> {
    let next = 0;
    const turn = async () => {
      const at = Math.max(Date.now(), next);
      next = at + gapMs;
      const wait = at - Date.now();
      if (wait > 0) {
        await new Promise((done) => setTimeout(done, wait));
      }
    };
    const pace = {
      until: signal ? AbortSignal.any([until, signal]) : until,
      turn,
    };

    const robotsFiles = new Map<
      string,
      ReturnType<SeoAuditCrawler['robots']>
    >();
    const robotsOf = (url: URL) => {
      const found =
        robotsFiles.get(url.origin) ?? this.robots(url.origin, pace);
      robotsFiles.set(url.origin, found);
      return found;
    };

    // https first, http when nothing answers there
    let home = known.length ? new URL(known[0].url) : start;
    let rules = await robotsOf(home);
    if (
      !known.length &&
      'failure' in rules &&
      rules.failure !== 'robots' &&
      home.protocol === 'https:'
    ) {
      home = new URL(home.href.replace(/^https:/, 'http:'));
      rules = await robotsOf(home);
    }
    if ('failure' in rules) {
      return {
        refused:
          rules.failure !== 'robots'
            ? UNOPENED
            : rules.status === 429
            ? slowDown(rules.status)
            : NO_ROBOTS,
      };
    }

    // the same website, and not what its robots.txt keeps us from
    const may: May = async (url) => {
      if (!isSameSite(url, home)) {
        return { kind: 'offsite', to: url };
      }
      const found = await robotsOf(url);
      if ('failure' in found) {
        return found;
      }
      return isAllowed(found, ROBOTS_AGENT, `${url.pathname}${url.search}`)
        ? undefined
        : { kind: 'blocked' };
    };

    const rows = new Map(known.map((row) => [row.url, row.facts]));
    const read = known.filter((row) => !row.facts.alias);
    const claimed = new Set(
      read
        .filter((row) => row.facts.content)
        .map((row) => pageKey(row.facts.finalUrl))
    );
    let count = read.length;
    let blocked = 0;
    let tries = 0;
    let dropped = false;
    let skipped = false;
    let lost = false;
    let busyInRow = 0;
    const toldToWait = () => busyInRow >= BUSY_IN_A_ROW;

    const queue: { url: string; depth: number }[] = [];
    const seen = new Set([home.href]);
    const spellings = new Map<string, number>();
    const listed = new Set<string>();
    const enqueue = (url: string, depth: number) => {
      if (seen.has(url)) {
        return;
      }
      const { origin, pathname, search } = new URL(url);
      if (depth > MAX_DEPTH) {
        dropped = true;
        return;
      }
      // what the sitemap lists is a page by the website's own word
      if (search && !listed.has(url)) {
        const used = spellings.get(origin + pathname) ?? 0;
        if (used >= SEO_AUDIT_VERSIONS) {
          dropped = true;
          skipped = true;
          return;
        }
        spellings.set(origin + pathname, used + 1);
      }
      seen.add(url);
      queue.push({ url, depth });
    };
    const follow = (facts: SeoAuditPageFacts, depth: number) =>
      facts.content?.links.forEach((link) => enqueue(link, depth + 1));

    // undefined: told to stop
    const keep = async (url: string, facts: SeoAuditPageFacts) => {
      const key = pageKey(facts.finalUrl);
      // a page already read: only how this address led there is new. An
      // address that failed holds no page, and so stands for none
      if (facts.content && claimed.has(key)) {
        const { content: _content, ...way } = facts;
        facts = { ...way, alias: true };
      } else {
        count += 1;
        if (facts.content) {
          claimed.add(key);
        }
      }
      rows.set(url, facts);
      return (await onPage({ url, facts })) ? facts : undefined;
    };

    const first = rows.has(home.href)
      ? undefined
      : await this.visit(home, home, may, pace);
    if (!rows.has(home.href)) {
      const refused = refusal(first, home);
      if (refused) {
        return { refused };
      }
    }
    const sitemap = await this.sitemap(rules.sitemaps, home, may, pace);
    sitemap.urls.forEach((url) => listed.add(url));
    if (first?.kind === 'page' && !(await keep(home.href, first.facts))) {
      return { stopped: true };
    }
    // here rather than through the queue, so that even a limit of one page
    // knows there was more
    follow(rows.get(home.href)!, 0);

    // false: told to stop
    const drain = async () => {
      while (
        queue.length &&
        count < maxPages &&
        tries < maxPages * TRIES_PER_PAGE &&
        !toldToWait() &&
        !pace.until.aborted
      ) {
        // a stop must not wait for the next page worth keeping
        if (goOn && !(await goOn())) {
          return false;
        }
        const batch: typeof queue = [];
        while (
          queue.length &&
          batch.length < Math.min(CONCURRENCY, maxPages - count)
        ) {
          const next = queue.shift()!;
          const done = rows.get(next.url);
          if (done) {
            follow(done, next.depth);
          } else {
            batch.push(next);
          }
        }
        tries += batch.length;
        const visits = await Promise.all(
          batch.map((item) => this.visit(new URL(item.url), home, may, pace))
        );
        for (const [index, visit] of visits.entries()) {
          if (!visit) {
            lost = true;
          }
          blocked += visit?.kind === 'blocked' ? 1 : 0;
          if (visit?.kind !== 'page') {
            continue;
          }
          const facts = await keep(batch[index].url, visit.facts);
          if (!facts) {
            return false;
          }
          if (!toldToWait()) {
            busyInRow = isBusy(facts.status) ? busyInRow + 1 : 0;
          }
          follow(facts, batch[index].depth);
        }
      }
      return true;
    };
    const waiting = () => queue.some((item) => !rows.has(item.url));

    if (!(await drain())) {
      return { stopped: true };
    }
    // a page we did not open, or did not read whole, may have had links of its
    // own
    const linksDone =
      !waiting() &&
      !lost &&
      !dropped &&
      !blocked &&
      ![...rows.values()].some(
        ({ status, failure, content }) =>
          content?.linksCut ||
          (status === null && failure !== 'loop') ||
          [401, 403, 429].includes(status ?? 0) ||
          (status ?? 0) >= 500
      );

    sitemap.urls.forEach((url) => enqueue(url, 0));
    if (!(await drain())) {
      return { stopped: true };
    }

    const left = waiting();
    return {
      home: home.href,
      rows: [...rows].map(([url, facts]) => ({ url, facts })),
      sitemap,
      linksDone,
      limit:
        toldToWait() && left
          ? 'busy'
          : until.aborted && (left || lost)
          ? 'time'
          : left
          ? 'pages'
          : skipped
          ? 'variants'
          : null,
      blocked,
    };
  }
}
