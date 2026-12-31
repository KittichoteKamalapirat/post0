import { HttpException, Injectable } from '@nestjs/common';
import net from 'node:net';
import { ssrfSafeDispatcher } from '@post0/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import { ioRedis } from '@post0/nestjs-libraries/redis/redis.service';
import {
  asText,
  isHostOn,
  isPlainWebUrl,
  readPublicUrl,
} from '@post0/nestjs-libraries/integrations/social/public-link';
import {
  SiteCheckAssistant,
  SiteCheckExtra,
  SiteCheckItem,
  SiteCheckResult,
  SiteCheckStatus,
} from '@post0/nestjs-libraries/dtos/site-check/site.check.dto';
import { readPage, SitePage } from './site-check.page';
import { isAllowed, readRobots, Robots } from './site-check.robots';

const RESULT_KEPT = 120;
// Checks of one site in an hour, whoever asks, so nobody can use the checker
// to send traffic to a site that is not theirs
const CHECKS_PER_HOST = 60;
const PAGE_TIMEOUT_MS = 8000;
const FILE_TIMEOUT_MS = 6000;
const MAX_REDIRECTS = 5;
const MAX_PAGE_BYTES = 2 * 1024 * 1024;
const MAX_FILE_BYTES = 512 * 1024;
const ENOUGH_WORDS = 100;
const HARDLY_ANY_WORDS = 30;

const USER_AGENT =
  'Mozilla/5.0 (compatible; Post0SiteCheck/1.0; +https://post0.ai/tools/ai-readiness-checker)';

// The crawlers each company documents for its search answers. Blocking the
// training crawlers below is a fair choice and does not hide a site.
// https://developers.openai.com/api/docs/bots
// https://support.claude.com/en/articles/8896518
// https://docs.perplexity.ai/docs/resources/perplexity-crawlers
// https://developers.google.com/search/docs/appearance/ai-features
const ASSISTANTS: Omit<SiteCheckAssistant, 'allowed'>[] = [
  { id: 'chatgpt', name: 'ChatGPT', bot: 'OAI-SearchBot' },
  { id: 'claude', name: 'Claude', bot: 'Claude-SearchBot' },
  { id: 'perplexity', name: 'Perplexity', bot: 'PerplexityBot' },
  { id: 'google', name: 'Google AI', bot: 'Googlebot' },
  { id: 'copilot', name: 'Copilot', bot: 'Bingbot' },
];
const TRAINING_BOTS = ['GPTBot', 'ClaudeBot', 'Google-Extended', 'CCBot'];

// Many firewalls turn away anyone else who says Googlebot or Bingbot, and are
// right to, so only the other three are tried at the door
const DOOR_BOTS = ['OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot'];
// One address there is one app, not the whole site
export const STORES = ['apps.apple.com', 'play.google.com'];

const TURNED_AWAY = [401, 402, 403, 406, 429, 503];
// Too many visits at once can also end in 429 or 503
const REFUSED = [401, 402, 403, 406];

const list = (names: string[]) =>
  names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

type Read = { url: URL; status: number; headers: Headers; body: Buffer };

@Injectable()
export class SiteCheckService {
  async check(address: string): Promise<SiteCheckResult> {
    const start = this.address(address);
    const kept = `siteCheck:${start.href}`;
    const known = await ioRedis.get(kept);
    if (known) {
      return JSON.parse(known);
    }

    await this.countVisit(start.hostname);
    const result = await this.run(start);
    await ioRedis.set(kept, JSON.stringify(result), 'EX', RESULT_KEPT);
    return result;
  }

  private async countVisit(host: string) {
    const counter = `siteChecks:${host}`;
    const checks = await ioRedis.incr(counter);
    if (checks === 1) {
      await ioRedis.expire(counter, 3600);
    }
    if (checks > CHECKS_PER_HOST) {
      throw new HttpException(
        'This site was checked many times in the last hour. Try again later.',
        429
      );
    }
  }

  // also how other tools on the site read a website a visitor typed. Some
  // pages are told apart by their query (`search`), like an app on Google Play
  address(text: string, search = false) {
    const value = text.trim();
    let url: URL | undefined;
    try {
      url = new URL(
        /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`
      );
    } catch {
      /** answered below **/
    }
    if (!url || !this.isPublicName(url) || !url.hostname.includes('.')) {
      throw new HttpException(
        'Enter a website address, like example.com.',
        400
      );
    }
    if (!search) {
      url.search = '';
    }
    url.hash = '';
    return url;
  }

  // A connection to a bare IP address skips the DNS lookup that refuses private
  // networks, so only names are read
  private isPublicName(url: URL) {
    return (
      isPlainWebUrl(url) && !net.isIP(url.hostname.replace(/^\[|\]$/g, ''))
    );
  }

  private async read(
    start: URL,
    options: {
      timeout: number;
      maxBytes: number;
      accept?: string;
      userAgent?: string;
    }
  ): Promise<Read | undefined> {
    const signal = AbortSignal.timeout(options.timeout);
    let url = start;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!this.isPublicName(url)) {
        return undefined;
      }
      const response = await readPublicUrl(url, {
        signal,
        maxBytes: options.maxBytes,
        accept: options.accept,
        userAgent: options.userAgent ?? USER_AGENT,
        // Anyone may ask and gets the text back, so the guard stays on even
        // where DISABLE_SSRF_PROTECTION lets an owner reach a private network
        dispatcher: ssrfSafeDispatcher,
      });
      const location = response?.headers.get('location');
      if (
        !response ||
        response.status < 300 ||
        response.status >= 400 ||
        !location
      ) {
        return response && { url, ...response };
      }
      try {
        url = new URL(location, url);
      } catch {
        return undefined;
      }
    }
    return undefined;
  }

  private file(url: URL, accept?: string) {
    return this.read(url, {
      timeout: FILE_TIMEOUT_MS,
      maxBytes: MAX_FILE_BYTES,
      accept,
    });
  }

  private async page(start: URL) {
    const options = {
      timeout: PAGE_TIMEOUT_MS,
      maxBytes: MAX_PAGE_BYTES,
      accept: 'text/html,application/xhtml+xml',
    };
    const page =
      (await this.read(start, options)) ??
      (start.protocol === 'https:'
        ? await this.read(
            new URL(start.href.replace('https:', 'http:')),
            options
          )
        : undefined);

    const host = start.hostname;
    if (!page) {
      throw new HttpException(
        `We could not reach ${host}. Check the spelling, or try again in a minute.`,
        422
      );
    }
    if (TURNED_AWAY.includes(page.status)) {
      throw new HttpException(
        `${host} turned our checker away (error ${page.status}), so we can't see what AI sees. A firewall or bot protection is the usual reason, and it may turn AI away too.`,
        422
      );
    }
    if (page.status !== 200) {
      throw new HttpException(
        `${host} answered with error ${page.status} instead of a page. Check the address.`,
        422
      );
    }
    if (!/html/i.test(page.headers.get('content-type') ?? 'text/html')) {
      throw new HttpException(
        'That address is a file, not a web page. Enter a page of the site.',
        422
      );
    }
    return page;
  }

  // Just the page, without a check, for a form that is filled in from it
  async visit(address: string) {
    const start = this.address(address, true);
    await this.countVisit(this.visited(start));
    const { url, headers, body } = await this.page(start);
    if (url.hostname !== start.hostname) {
      await this.countVisit(this.visited(url));
    }
    return { url, page: readPage(body, headers.get('content-type')) };
  }

  // Every app is on the same few stores, so there each page counts by itself
  private visited(url: URL) {
    return isHostOn(url, STORES)
      ? `${url.hostname}${url.pathname}${url.search}`
      : url.hostname;
  }

  private async run(start: URL): Promise<SiteCheckResult> {
    const response = await this.page(start);
    const { url } = response;
    if (url.hostname !== start.hostname) {
      await this.countVisit(url.hostname);
    }
    const page = readPage(response.body, response.headers.get('content-type'));

    const [robotsFile, llms, markdown, ...doors] = await Promise.all([
      this.file(new URL('/robots.txt', url)),
      this.file(new URL('/llms.txt', url)),
      this.file(url, 'text/markdown'),
      ...DOOR_BOTS.map((bot) =>
        this.read(url, {
          timeout: FILE_TIMEOUT_MS,
          maxBytes: 0,
          accept: 'text/html,application/xhtml+xml',
          userAgent: `Mozilla/5.0 (compatible; Post0SiteCheck/1.0; testing access for ${bot}; +https://post0.ai/tools/ai-readiness-checker)`,
        })
      ),
    ]);

    const robots = readRobots(
      robotsFile?.status === 200 ? robotsFile.body.toString('utf8') : ''
    );
    const assistants = ASSISTANTS.map((assistant) => ({
      ...assistant,
      allowed: isAllowed(robots, assistant.bot, url.pathname),
    }));
    const answers = DOOR_BOTS.map((bot, index) => ({
      bot,
      status: doors[index]?.status ?? 0,
    }));

    const checks = [
      this.robotsCheck(assistants, robotsFile?.status),
      this.serverCheck(answers),
      this.noindexCheck(page, response.headers.get('x-robots-tag')),
      this.textCheck(page),
      ...this.labelChecks(page),
      this.structuredCheck(page),
      await this.sitemapCheck(robots, url),
      this.canonicalCheck(page, url),
    ];

    const host = url.hostname.replace(/^www\./, '');
    const score = checks.reduce((sum, check) => sum + check.points, 0);
    return {
      url: url.href,
      host,
      checkedAt: new Date().toISOString(),
      score,
      verdict: this.verdict(host, score, page, assistants, checks),
      prompt: this.prompt(url, checks),
      assistants,
      checks,
      extras: this.extras(robots, url, llms, markdown),
      seen: {
        title: page.title,
        description: page.description,
        heading: page.headings[0] ?? null,
        words: page.words,
        text: page.excerpt,
      },
    };
  }

  // We read one page, and as an app that runs no JavaScript, so the sentence
  // says no more than that. Google does run it, hence "most"
  private verdict(
    host: string,
    score: number,
    page: SitePage,
    assistants: SiteCheckAssistant[],
    checks: SiteCheckItem[]
  ) {
    const has = (id: SiteCheckItem['id'], status: SiteCheckStatus) =>
      checks.some((check) => check.id === id && check.status === status);
    const blocked = assistants.filter((assistant) => !assistant.allowed);
    if (blocked.length === assistants.length) {
      return `${host} asks AI assistants to stay out.`;
    }
    if (blocked.length) {
      return `${host} asks ${list(blocked.map((a) => a.name))} to stay out.`;
    }
    if (has('noindex', 'fail')) {
      return `This ${host} page asks to be left out of search.`;
    }
    if (has('text', 'fail')) {
      return `Most AI apps see ${
        page.words ? 'almost no' : 'no'
      } text on this ${host} page.`;
    }
    if (has('server', 'warn')) {
      return `${host} may turn some AI apps away.`;
    }
    return score >= 90
      ? `AI can read this ${host} page.`
      : `AI can read this ${host} page, with a few gaps.`;
  }

  // For a coding assistant that has the site's code. It holds our own words
  // only, never text from the page, which could carry orders of its own
  private prompt(url: URL, checks: SiteCheckItem[]) {
    const open = checks.filter((check) => check.fix);
    if (!open.length) {
      return null;
    }
    return [
      `Make ${url.origin}${url.pathname} easier for AI assistants to read. Fix these points in this project, change nothing else, and tell me about any you cannot fix in code:`,
      ...open.map((check, index) =>
        [`${index + 1}. ${check.label}. ${check.fix}`, check.code]
          .filter(Boolean)
          .join('\n')
      ),
    ].join('\n\n');
  }

  private item(
    check: Pick<SiteCheckItem, 'id' | 'label' | 'max' | 'found'> & {
      status: SiteCheckStatus;
      points?: number;
      // the label while points are missing
      task: string;
      fix: string;
      code?: string;
    }
  ): SiteCheckItem {
    const { task, fix, code, points, ...rest } = check;
    const byStatus = {
      pass: rest.max,
      warn: Math.round(rest.max / 2),
      fail: 0,
    };
    return {
      ...rest,
      points: points ?? byStatus[rest.status],
      ...(rest.status === 'pass'
        ? {}
        : { label: task, fix, ...(code ? { code } : {}) }),
    };
  }

  private robotsCheck(assistants: SiteCheckAssistant[], status?: number) {
    const base = {
      id: 'robots' as const,
      label: `${list(assistants.map((a) => a.name))} are allowed in`,
      task: 'Let every AI assistant in',
      max: 30,
    };
    // A crawler that gets a server error for robots.txt stays away to be safe
    if (!status || status >= 500) {
      return this.item({
        ...base,
        status: 'warn',
        found: status
          ? `Your robots.txt answered with error ${status}, and crawlers may stay away until it works.`
          : 'Your robots.txt did not answer in time, and crawlers may stay away until it does.',
        fix: 'Make /robots.txt answer, or let it answer 404 if you do not need one.',
      });
    }

    const blocked = assistants.filter((assistant) => !assistant.allowed);
    if (!blocked.length) {
      return this.item({
        ...base,
        status: 'pass',
        found: `Your robots.txt lets in ${list(
          assistants.map((a) => a.name)
        )}.`,
        fix: '',
      });
    }
    return this.item({
      ...base,
      status: blocked.length > 2 ? 'fail' : 'warn',
      points: Math.round(
        (base.max * (assistants.length - blocked.length)) / assistants.length
      ),
      found: `Your robots.txt keeps out ${list(blocked.map((a) => a.name))}.`,
      fix: 'Add these lines to your robots.txt, and remove any other rule for the same names. This only covers search answers. You can still block AI training.',
      code: blocked
        .map((assistant) => `User-agent: ${assistant.bot}\nAllow: /`)
        .join('\n\n'),
    });
  }

  private serverCheck(answers: { bot: string; status: number }[]) {
    const names = (some: { bot: string }[]) => list(some.map((a) => a.bot));
    const refused = answers.filter((a) => REFUSED.includes(a.status));
    const silent = answers.filter((a) => a.status < 200 || a.status >= 300);
    return this.item({
      id: 'server',
      label: 'Your server answers AI crawlers',
      task: 'Let AI crawlers through your firewall',
      max: 5,
      status: silent.length ? 'warn' : 'pass',
      found: refused.length
        ? `Your server turned away a visit that named ${names(
            refused
          )}, but let a normal visit in.`
        : silent.length
        ? `Your server did not answer a visit that named ${names(
            silent
          )}, so we can't be sure it lets AI in.`
        : 'Visits that name an AI crawler get the page.',
      fix: 'Look for a rule called "Block AI bots" or "Bot fight mode" in your firewall or hosting settings. We do not visit from the real crawlers’ addresses, so confirm in your firewall log before you change anything.',
    });
  }

  private noindexCheck(page: SitePage, header: string | null) {
    const hidden = /(^|[\s,:])noindex\b|(^|,)\s*none\s*(,|$)/i.test(
      `${page.robots},${header ?? ''}`
    );
    return this.item({
      id: 'noindex',
      label: 'The page may be shown in search',
      task: 'Let the page show up in search',
      max: 10,
      status: hidden ? 'fail' : 'pass',
      found: hidden
        ? 'This page is marked noindex, which asks search engines to leave it out.'
        : 'Nothing on the page asks search engines to leave it out.',
      fix: 'Remove noindex from the robots meta tag or the X-Robots-Tag header, unless you want this page hidden.',
    });
  }

  private textCheck(page: SitePage) {
    const count = `${page.words} ${page.words === 1 ? 'word' : 'words'}`;
    const status =
      page.words >= ENOUGH_WORDS
        ? 'pass'
        : page.words >= HARDLY_ANY_WORDS
        ? 'warn'
        : 'fail';
    return this.item({
      id: 'text',
      label: 'The text is there without JavaScript',
      task: 'Give AI more text to read',
      max: 35,
      status,
      found:
        status === 'pass'
          ? `AI can read ${count} without running any code.`
          : page.scripts
          ? `${
              page.words ? `Only ${count}` : 'No words'
            } can be read without running JavaScript.`
          : page.words
          ? `There are only ${count} on the page.`
          : 'There are no words on the page.',
      fix: page.scripts
        ? 'Google runs JavaScript, but most other AI crawlers do not. Send the main text in the HTML itself, with server rendering or a static build. If your page does have text, your site may have shown us a bot check instead, and AI may get the same.'
        : 'Say in plain text what you do, who it is for and what it costs. Text inside pictures does not count.',
    });
  }

  private labelChecks(page: SitePage) {
    const [heading] = page.headings;
    return [
      this.item({
        id: 'title',
        label: 'The page has a title',
        task: 'Add a title',
        max: 4,
        status: page.title ? 'pass' : 'fail',
        found: page.title ? `“${page.title}”` : 'The page has no title.',
        fix: 'Add a title that says what the site is, in the head of the page.',
        code: '<title>Your name: what you do in a few words</title>',
      }),
      this.item({
        id: 'description',
        label: 'The page describes itself',
        task: 'Add a description',
        max: 4,
        status: page.description ? 'pass' : 'fail',
        found: page.description
          ? `“${page.description}”`
          : 'The page has no description.',
        fix: 'Add one or two sentences about what you offer and for whom.',
        code: '<meta name="description" content="What you offer, and who it is for.">',
      }),
      this.item({
        id: 'heading',
        label: 'The page has one main heading',
        task: 'Use one main heading',
        max: 4,
        status:
          page.headings.length === 1
            ? 'pass'
            : page.headings.length
            ? 'warn'
            : 'fail',
        found: !heading
          ? 'The page has no main heading (h1).'
          : page.headings.length === 1
          ? `“${heading}”`
          : `The page has ${page.headings.length} main headings (h1), so it is less clear what it is about.`,
        fix: 'Use one h1 for what the page is about, and h2 for the parts below it.',
      }),
    ];
  }

  private structuredCheck(page: SitePage) {
    return this.item({
      id: 'structured',
      label: 'Facts are labelled for machines',
      task: 'Label your facts for machines',
      max: 2,
      status: page.types.length ? 'pass' : 'fail',
      found: page.types.length
        ? `The page has structured data: ${list(page.types.slice(0, 4))}.`
        : 'The page has no structured data (JSON-LD).',
      fix: 'Add your name, address and logo as structured data. Google says AI answers do not need it, but it removes doubt about who you are.',
      code: '<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "Your name",\n  "url": "https://example.com",\n  "logo": "https://example.com/logo.png"\n}\n</script>',
    });
  }

  private async sitemapCheck(robots: Robots, url: URL) {
    let address = new URL('/sitemap.xml', url);
    try {
      address = new URL(robots.sitemaps[0] ?? address, url);
    } catch {
      /** a broken line, the usual address is tried instead **/
    }
    const sitemap = await this.file(address);
    const exists =
      sitemap?.status === 200 &&
      (/gzip/i.test(sitemap.headers.get('content-type') ?? '') ||
        /<(urlset|sitemapindex)[\s>]/i.test(sitemap.body.toString('utf8')));
    return this.item({
      id: 'sitemap',
      label: 'Your pages are listed in a sitemap',
      task: 'Add a sitemap',
      max: 3,
      status: exists ? 'pass' : 'fail',
      found: exists
        ? `Found at ${asText(address.pathname, 80)}.`
        : 'We found no sitemap in robots.txt or at /sitemap.xml.',
      fix: 'Most site builders make one for you. Name it in robots.txt so crawlers find it.',
      code: `Sitemap: ${url.origin}/sitemap.xml`,
    });
  }

  // A page may leave this out, search engines then choose by themselves. What
  // does harm is a page that names another site, often a test site left behind
  private canonicalCheck(page: SitePage, url: URL) {
    const name = (address: URL) => address.hostname.replace(/^www\./, '');
    let official = url;
    try {
      official = new URL(page.canonical, url);
    } catch {
      /** a broken address names no other site **/
    }
    // m.example.com may name example.com, and the other way round
    const elsewhere =
      !!official.hostname &&
      !isHostOn(url, [name(official)]) &&
      !isHostOn(official, [name(url)]);
    return this.item({
      id: 'canonical',
      label: 'No other site is named as the official one',
      task: 'Name your own site as the official one',
      max: 3,
      status: elsewhere ? 'fail' : 'pass',
      found: elsewhere
        ? `The page says its official address is on ${asText(
            name(official),
            80
          )}, so AI may show that site instead.`
        : 'The page names no other site as its official address.',
      fix: 'Point the canonical link to this page, unless the other site is the one you want people to find.',
      code: `<link rel="canonical" href="${url.origin}${url.pathname}">`,
    });
  }

  private extras(
    robots: Robots,
    url: URL,
    llms?: Read,
    markdown?: Read
  ): SiteCheckExtra[] {
    const isMarkdown = (file?: Read) =>
      file?.status === 200 &&
      !/html/i.test(file.headers.get('content-type') ?? '') &&
      !/^\s*</.test(file.body.subarray(0, 200).toString('utf8'));
    const hasLlms = !!isMarkdown(llms) && !!llms?.body.length;
    const hasMarkdown =
      !!isMarkdown(markdown) &&
      /markdown/i.test(markdown?.headers.get('content-type') ?? '');
    const training = TRAINING_BOTS.filter((bot) =>
      isAllowed(robots, bot, url.pathname)
    );
    return [
      {
        id: 'llms',
        label: 'llms.txt',
        on: hasLlms,
        found: hasLlms
          ? 'You have one. Some coding agents read it.'
          : 'You have none. Google ignores this file, so skip it unless developers use your site.',
      },
      {
        id: 'markdown',
        label: 'Markdown version',
        on: hasMarkdown,
        found: hasMarkdown
          ? 'Agents that ask for Markdown get it.'
          : 'Agents that ask for Markdown get the normal page, which is fine for most sites.',
      },
      {
        id: 'training',
        label: 'AI training',
        on: !!training.length,
        found: !training.length
          ? 'You block AI training. That does not hide you from answers.'
          : training.length === TRAINING_BOTS.length
          ? 'Your site may be used to train AI. That is your choice, and it does not change your score.'
          : `You let in ${list(
              training
            )} and block the rest. That does not change your score.`,
      },
    ];
  }
}
