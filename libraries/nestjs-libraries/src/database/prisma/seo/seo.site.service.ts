import net from 'node:net';
import { HttpException, Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { uniqBy } from 'lodash';
import { SeoService } from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import {
  brandKey,
  domainStem,
  matchBrands,
  onSite,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.matching';
import {
  SeoCompetitorDto,
  SeoSetup,
  SeoSetupDraft,
  SeoWebsiteDto,
  SeoWebsiteIcon,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { SiteCheckResult } from '@post0/nestjs-libraries/dtos/site-check/site.check.dto';
import { ssrfSafeDispatcher } from '@post0/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import {
  asText,
  isPlainWebUrl,
  readPublicUrl,
} from '@post0/nestjs-libraries/integrations/social/public-link';
import { OpenaiService } from '@post0/nestjs-libraries/openai/openai.service';
import { generationError } from '@post0/nestjs-libraries/openai/generation.error';
import { readPage } from '@post0/nestjs-libraries/site-check/site-check.page';
import { SiteCheckService } from '@post0/nestjs-libraries/site-check/site-check.service';
import { ioRedis } from '@post0/nestjs-libraries/redis/redis.service';

const { fileTypeFromBuffer } = require('file-type');

// longer than the reading and both tries of the model
const SETUP_LOCK_SECONDS = 120;
// free for the customer, but each one reads a website and asks a model
const MAX_SETUPS_PER_DAY = 10;
const MAX_SITE_VISITS_PER_DAY = 60;
// the icon of a website being typed: somebody is waiting for it, and only the
// head of the page is needed
const ICON_SITE_TIMEOUT_MS = 5000;
// free, and asked while somebody types, so it has a limit of its own
const MAX_ICON_LOOKUPS_PER_DAY = 100;
// lookups that visit one website in an hour, whoever asks, so nobody can use
// them to send traffic to a website that is not theirs
const ICON_VISITS_PER_HOST = 60;
const ICON_KEPT_SECONDS = 600;
// a website that did not answer may do so on the next try
const NO_ANSWER_KEPT_SECONDS = 60;
// no home page there, which is also what website builders answer for a name
// nobody took. Any other answer, a refusal too, comes from a website
const NO_PAGE = [404, 410];
const ICON_TIMEOUT_MS = 4000;
const MAX_ICON_PAGE_BYTES = 512 * 1024;
const MAX_ICON_BYTES = 100 * 1024;
const MAX_REDIRECTS = 5;
const ICON_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/x-icon',
];
const UNREAD =
  'We could not read that website. You can still fill in the form yourself.';
const CHECKED_A_LOT =
  'This website was checked a lot in the last hour. Please try again later.';

// "this tool" or "it" points at a page the assistant being asked never saw
const NEEDS_THE_PAGE =
  /\bthis (tool|app|product|service|platform|software|site|website|company)\b|\bits\b|\b(does|can|will|would|should) it\b/i;

// what the model listed, held to the limits of the form it fills
export const cleanSetup = (draft: SeoSetupDraft, domain: string): SeoSetup => {
  const site = domain.replace(/^www\./, '');
  const brand = asText(draft.brand, 80) || '';
  const description = asText(draft.description, 600) || '';
  const own = [{ name: brand, domain: site, own: true }];
  // "Acme Inc" at acme.com is also just "Acme"
  const stem = domainStem(site);
  if (stem && brandKey(brand).startsWith(brandKey(stem))) {
    own.push({ name: stem, domain: site, own: true });
  }

  return {
    brand,
    description: description.length >= 10 ? description : '',
    questions: uniqBy(
      draft.questions
        .map((p) => asText(p, Infinity) || '')
        .filter(
          (p) =>
            p.length >= 5 &&
            p.length <= 300 &&
            !NEEDS_THE_PAGE.test(p) &&
            // a question that names the customer says nothing about who gets named
            !matchBrands(p, [], own).some((match) => match.mentioned)
        ),
      (p) => p.toLowerCase()
    ).slice(0, 5),
    competitors: uniqBy(
      draft.competitors.flatMap((p) => {
        const rival = plainToInstance(SeoCompetitorDto, {
          name: asText(p.name, 80) || '',
          domain: p.domain || undefined,
        });
        const wrong = validateSync(rival).map((error) => error.property);
        if (wrong.includes('name')) {
          return [];
        }
        return [
          {
            name: rival.name,
            ...(rival.domain && !wrong.includes('domain')
              ? { domain: rival.domain }
              : {}),
          },
        ];
      }),
      (p) => p.name.toLowerCase()
    )
      .filter(
        (p) =>
          p.name.toLowerCase() !== brand.toLowerCase() &&
          !(p.domain && onSite(p.domain, site))
      )
      .slice(0, 5),
  };
};

@Injectable()
export class SeoSiteService {
  // the websites being looked at right now
  private _looking = new Map<string, Promise<SeoWebsiteIcon>>();

  constructor(
    private _seoService: SeoService,
    private _siteCheckService: SiteCheckService,
    private _openAi: OpenaiService
  ) {}

  // what the home page says, as the shared checker reads it
  private async read(domain: string) {
    let seen: SiteCheckResult['seen'];
    try {
      ({ seen } = await this._siteCheckService.check(domain));
    } catch (err) {
      // the checker's reasons are written for its own page, not for this form
      if (!(err instanceof HttpException)) {
        throw err;
      }
      throw err.getStatus() === 429
        ? new HttpException(CHECKED_A_LOT, 429)
        : new HttpException(UNREAD, 422);
    }

    const { title, description, heading, text } = seen;
    if (!title && !description && !heading && !text) {
      throw new HttpException(UNREAD, 422);
    }
    // the checker keeps only the start of a long page, so this costs no more
    return { title, description, heading, text };
  }

  // our server does the visiting, so a workspace gets so many websites a day
  private async countVisit(org: string) {
    if (
      (await this._seoService.countToday('seoSiteVisits', org)) >
      MAX_SITE_VISITS_PER_DAY
    ) {
      throw new HttpException(
        'You checked a lot of websites today. Try again tomorrow.',
        429
      );
    }
  }

  // apart from the site check's count, so a lookup made while somebody types
  // never uses up what the check and the setup need
  private async countIconVisit(host: string) {
    const counter = `seoWebsiteIconVisits:${host}`;
    const visits = await ioRedis.incr(counter);
    if (visits === 1) {
      await ioRedis.expire(counter, 3600);
    }
    if (visits > ICON_VISITS_PER_HOST) {
      throw new HttpException(CHECKED_A_LOT, 429);
    }
  }

  // Follows an address to what it answers. Every step is checked and goes
  // through the guard, so nothing reaches a private network
  private async open(
    start: URL,
    signal: AbortSignal,
    maxBytes: number,
    // asked before each visit, and stops it by throwing
    visit?: (host: string) => Promise<void>
  ) {
    let url = start;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      // a bare IP address skips the name lookup that refuses private networks
      if (
        !isPlainWebUrl(url) ||
        net.isIP(url.hostname.replace(/^\[|\]$/g, ''))
      ) {
        return undefined;
      }
      await visit?.(url.hostname);
      const response = await readPublicUrl(url, {
        signal,
        maxBytes,
        // anyone may type any name, so the guard stays on even where
        // DISABLE_SSRF_PROTECTION lets an owner reach a private network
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

  // The icon as a data URL, so the customer's browser asks no other site. Only
  // a small file that is a picture by its own bytes
  private async picture(address: string, page: URL, signal: AbortSignal) {
    let url: URL;
    try {
      url = new URL(address, page);
    } catch {
      return undefined;
    }
    const file = await this.open(url, signal, MAX_ICON_BYTES + 1);
    if (file?.status !== 200 || file.body.length > MAX_ICON_BYTES) {
      return undefined;
    }
    // an SVG is text, which its bytes do not tell apart. It is only ever shown
    // through <img>, which runs nothing in it
    const type =
      /^image\/svg\+xml/i.test(file.headers.get('content-type') ?? '') &&
      file.body.includes('<svg')
        ? 'image/svg+xml'
        : (await fileTypeFromBuffer(file.body))?.mime;
    return type === 'image/svg+xml' || ICON_TYPES.includes(type)
      ? `data:${type};base64,${file.body.toString('base64')}`
      : undefined;
  }

  private async lookAt(hostname: string): Promise<SeoWebsiteIcon> {
    // the website typed and the ones it leads to, each counted once
    const counted = new Set<string>();
    const count = async (host: string) => {
      if (!counted.has(host)) {
        counted.add(host);
        await this.countIconVisit(host);
      }
    };
    const read = (protocol: string) =>
      this.open(
        new URL(`${protocol}://${hostname}`),
        AbortSignal.timeout(ICON_SITE_TIMEOUT_MS),
        MAX_ICON_PAGE_BYTES,
        count
      );
    // some websites have no https
    const page = (await read('https')) ?? (await read('http'));
    if (!page || NO_PAGE.includes(page.status)) {
      return { reachable: false };
    }

    const signal = AbortSignal.timeout(ICON_TIMEOUT_MS);
    const { icon } = readPage(page.body, page.headers.get('content-type'));
    for (const address of [icon, '/favicon.ico']) {
      const found =
        address && (await this.picture(address, page.url, signal));
      if (found) {
        return { reachable: true, icon: found };
      }
    }
    return { reachable: true, icon: null };
  }

  // the same website asked for at the same time is read once, for all of them
  private look(hostname: string) {
    let looking = this._looking.get(hostname);
    if (!looking) {
      looking = this.lookAt(hostname).finally(() =>
        this._looking.delete(hostname)
      );
      this._looking.set(hostname, looking);
    }
    return looking;
  }

  // whether the website a customer is typing answers, and its icon. Free. The
  // answer stays in the cache for a few minutes and is written nowhere else
  async icon(org: string, { domain }: SeoWebsiteDto): Promise<SeoWebsiteIcon> {
    this._seoService.assertEnabled(org);
    const { hostname } = this._siteCheckService.address(domain);
    // each workspace its own: a shared answer would tell one past its limit
    // which websites the others looked up
    const kept = `seoWebsiteIcon:${org}:${hostname}`;
    const known = await ioRedis.get(kept);
    if (known) {
      return JSON.parse(known);
    }

    if (
      (await this._seoService.countToday('seoWebsiteIcons', org)) >
      MAX_ICON_LOOKUPS_PER_DAY
    ) {
      throw new HttpException(
        'You looked up a lot of websites today. Try again tomorrow.',
        429
      );
    }
    const found = await this.look(hostname);
    await ioRedis.set(
      kept,
      JSON.stringify(found),
      'EX',
      found.reachable ? ICON_KEPT_SECONDS : NO_ANSWER_KEPT_SECONDS
    );
    return found;
  }

  // the public tool's check as it is: nothing is charged or stored
  async check(org: string, { domain }: SeoWebsiteDto) {
    this._seoService.assertEnabled(org);
    await this.countVisit(org);
    return this._siteCheckService.check(domain);
  }

  async setup(org: string, { domain }: SeoWebsiteDto) {
    this._seoService.assertEnabled(org);
    if (!process.env.OPENAI_API_KEY) {
      throw new HttpException(
        'We cannot fill in from a website right now. You can still fill in the form yourself.',
        503
      );
    }

    return this._seoService.withLock(
      `seoSetup:${org}`,
      SETUP_LOCK_SECONDS,
      'We are already reading your website. Wait for it to finish.',
      async () => {
        await this.countVisit(org);
        const page = await this.read(domain);
        // counted when the model is asked, a website we could not read is free
        if (
          (await this._seoService.countToday('seoSetup', org)) >
          MAX_SETUPS_PER_DAY
        ) {
          throw new HttpException(
            'You filled in from a website a lot today. Try again tomorrow.',
            429
          );
        }

        try {
          return cleanSetup(
            await this._openAi.draftSeoSetup(domain, page),
            domain
          );
        } catch (err) {
          throw generationError(err);
        }
      }
    );
  }
}
