import { HttpException, Injectable } from '@nestjs/common';
import { sortBy, sumBy } from 'lodash';
import dayjs from 'dayjs';
import {
  SeoRankRun,
  SeoRepository,
  SeoWebsiteLoad,
  SeoWebsiteRun,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.repository';
import {
  allowancePart,
  notEnoughCredits,
  SEO_CREDITS_TYPE,
  SeoService,
  weekAfter,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import {
  pageTwoKey,
  PLAN_SHOWN_WEEKS,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.plan';
import { SubscriptionService } from '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import {
  DataforseoError,
  DataforseoService,
} from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import {
  CheckSeoRanksDto,
  SearchSeoKeywordsDto,
  SEO_MARKETS,
  SeoChargeKind,
  SeoKeyword,
  SeoLookupKind,
  SeoMarket,
  SeoRank,
  LoadSeoWebsiteDto,
  SeoWebsiteLoaded,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

// A credit covers up to 1 cent of what DataForSEO bills: a keyword search costs
// about 3.6 cents, one keyword's Google results 0.8. A price is per search, and
// for ranks per keyword
export const SEO_LOOKUP_PRICES: Record<SeoLookupKind, number> = {
  keywords: 5,
  ranks: 1,
};
// A load of a website's numbers, where a credit covers 0.8 cents at most. This
// month's numbers cost about 1.2 cents and the list of its searches nearest
// page 1 about 1.8, the past 12 months about 13.6. `numbers` is what a load of
// this month costs when the list did not come
export const SEO_WEBSITE_PRICES = { load: 4, numbers: 2, history: 17 };
// how many starts a workspace has in a day, a failed one included
type Cap = { counter: string; perDay: number; daily: string };
type Kind = Cap & { failed: string; running: string };
const KINDS: Record<SeoLookupKind, Kind & { price: number }> & {
  website: Kind;
  websiteHistory: Cap;
} = {
  keywords: {
    price: SEO_LOOKUP_PRICES.keywords,
    counter: 'seoKeywords',
    perDay: 30,
    failed: 'We could not get keywords this time. You were not charged.',
    running: 'A keyword search is already running. Wait for it to finish.',
    daily: 'You ran a lot of keyword searches today. Try again tomorrow.',
  },
  ranks: {
    price: SEO_LOOKUP_PRICES.ranks,
    counter: 'seoRanks',
    perDay: 30,
    failed: 'We could not check Google this time. You were not charged.',
    running: 'A rank check is already running. Wait for it to finish.',
    daily: 'You ran a lot of rank checks today. Try again tomorrow.',
  },
  website: {
    counter: 'seoWebsite',
    perDay: 30,
    failed:
      'We could not read the numbers. Nothing was charged. Please try again later.',
    running: 'Your website numbers are already loading. Wait for them.',
    daily: 'You loaded website numbers a lot today. Try again tomorrow.',
  },
  // the dearest call of them all, and a failed one costs the customer nothing
  websiteHistory: {
    counter: 'seoWebsiteHistory',
    perDay: 3,
    daily: 'You asked for the past 12 months a lot today. Try again tomorrow.',
  },
};
export const NO_WEBSITE_NUMBERS =
  'We found no Google search numbers for this website yet. You were not charged.';
const NO_WEBSITE_HISTORY =
  'We found no Google search numbers for this website in the past 12 months. You were not charged.';
const NO_KEYWORDS =
  'We found no keywords with search numbers for this word. You were not charged. Try a shorter or broader word.';
const CANNOT_RUN = 'This cannot be run right now';
const BUSY = 'Something else is being started. Try again in a moment.';

// what a run brought back. One that brought nothing is never paid for
type Delivery = { cost: number } & (
  | { result: SeoKeyword[] | SeoRank[]; credits: number }
  | { website: SeoWebsiteLoad; credits: number }
  | { error: string }
);
// the row a paid lookup starts as
type NewLookup = { kind: SeoChargeKind; input: string; credits: number };
// how a weekly run claims its turn in the write that makes its row. Nothing
// comes back when another sweep took it
type Claim = (row: NewLookup) => Promise<{ id: string } | undefined>;
// the caller's own reason not to start, asked under the start lock. It throws to
// tell the customer why, or answers false to leave quietly
type Allowed = (balance: { left: number }) => Promise<boolean>;
type Start = {
  claim?: Claim;
  allowed?: Allowed;
  // the day's limit, when it is not the one of the row's kind
  cap?: Cap;
};

@Injectable()
export class SeoLookupService {
  constructor(
    private _seoRepository: SeoRepository,
    private _seoService: SeoService,
    private _dataforseoService: DataforseoService,
    private _subscriptionService: SubscriptionService
  ) {}

  // The searches nearest page 1 that come with a load of this month. A list
  // that cannot be read is not paid for, and leaves the one before
  private async nearPageOne(
    org: string,
    { domain, market }: LoadSeoWebsiteDto,
    keywords: number
  ) {
    const numbers = SEO_WEBSITE_PRICES.numbers;
    // shows up for nothing, which needs no asking
    if (!keywords) {
      return { searches: [], cost: 0, credits: numbers };
    }
    try {
      // those somebody worked on come too, to see whether they moved
      const prefix = pageTwoKey(domain, market, '');
      const done = await this._seoRepository.getPlanDone(
        org,
        dayjs().subtract(PLAN_SHOWN_WEEKS, 'week').toDate()
      );
      const { searches, cost } = await this._dataforseoService.websiteSearches(
        domain,
        market,
        done
          .filter((p) => p.key.startsWith(prefix))
          .map((p) => p.key.slice(prefix.length))
      );
      return { searches, cost, credits: SEO_WEBSITE_PRICES.load };
    } catch (err) {
      console.error(`SEO searches of ${domain} failed:`, err);
      return {
        cost: err instanceof DataforseoError ? err.cost : 0,
        credits: numbers,
      };
    }
  }

  private end(org: string, id: string, delivery: Delivery) {
    if ('error' in delivery) {
      return this._seoRepository.endLookup(org, id, {
        status: 'failed',
        error: delivery.error,
        credits: 0,
        cost: delivery.cost,
      });
    }

    if ('website' in delivery) {
      const { months } = delivery.website;
      return this._seoRepository.endWebsiteLookup(
        org,
        id,
        {
          status: 'done',
          delivered: months.length,
          ranked: 0,
          credits: delivery.credits,
          cost: delivery.cost,
        },
        delivery.website
      );
    }

    const rows: (SeoKeyword | SeoRank)[] = delivery.result;
    return this._seoRepository.endLookup(org, id, {
      status: 'done',
      result: JSON.stringify(rows),
      delivered: rows.filter((p) => !('status' in p) || p.status !== 'failed')
        .length,
      ranked: rows.filter((p) => 'status' in p && p.status === 'ranked').length,
      credits: delivery.credits,
      cost: delivery.cost,
    });
  }

  private async createAndCharge(
    org: string,
    kind: SeoChargeKind,
    input: object,
    credits: number,
    {
      claim = (row) => this._seoRepository.createLookup(org, row),
      allowed,
      cap = KINDS[kind],
    }: Start
  ) {
    // first, as it closes cut-off runs, which must not count as running
    const balance = await this._seoService.credits(org);
    const running = await this._seoRepository.getRunningLookups(org);
    if (running.some((p) => p.kind === kind)) {
      throw new HttpException(KINDS[kind].running, 429);
    }

    if (allowed && !(await allowed(balance))) {
      return;
    }

    if (balance.left < credits) {
      throw notEnoughCredits(org, 'Not enough credits');
    }

    const { counter, perDay, daily } = cap;
    if ((await this._seoService.countToday(counter, org)) > perDay) {
      throw new HttpException(daily, 429);
    }

    const row = { kind, input: JSON.stringify(input), credits };
    const lookup = await claim(row);
    // a weekly run that another sweep took
    if (!lookup) {
      return;
    }

    try {
      // the row's id is the id of the charge, which is how it is settled
      await this._subscriptionService.chargeCredits(
        lookup.id,
        org,
        SEO_CREDITS_TYPE,
        credits,
        ...allowancePart(balance, credits)
      );
    } catch (err) {
      console.error(`Could not charge SEO lookup ${lookup.id}:`, err);
      await this.end(org, lookup.id, { error: KINDS[kind].failed, cost: 0 });
      throw new HttpException(CANNOT_RUN, 503);
    }

    return lookup;
  }

  private async run(
    org: string,
    kind: SeoChargeKind,
    input: object,
    credits: number,
    work: () => Promise<Delivery>,
    start: Start = {}
  ) {
    this._seoService.assertEnabled(org);
    if (!this._dataforseoService.enabled()) {
      throw new HttpException(CANNOT_RUN, 503);
    }

    const lookup = await this._seoService.withStartLock(org, BUSY, () =>
      this.createAndCharge(org, kind, input, credits, start)
    );
    if (!lookup) {
      return;
    }

    const { id } = lookup;
    let delivery: Delivery;
    try {
      delivery = await work();
    } catch (err) {
      console.error(`SEO lookup ${id} failed:`, err);
      delivery = {
        error: KINDS[kind].failed,
        cost: err instanceof DataforseoError ? err.cost : 0,
      };
    }

    try {
      await this.end(org, id, delivery);
    } catch (err) {
      // the row will close as cut off with no cost on it, so this is the record
      console.error(
        `SEO lookup ${id}: cost ${delivery.cost} was not saved:`,
        err
      );
      throw err;
    }

    return { id };
  }

  searchKeywords(org: string, { keyword, market }: SearchSeoKeywordsDto) {
    const { price } = KINDS.keywords;
    return this.run(org, 'keywords', { keyword, market }, price, async () => {
      const { keywords, cost } = await this._dataforseoService.keywordIdeas(
        keyword,
        market
      );
      return keywords.length
        ? { result: keywords, credits: price, cost }
        : { error: NO_KEYWORDS, cost };
    });
  }

  private async rank(
    domain: string,
    keyword: string,
    market: SeoMarket
  ): Promise<{ rank: SeoRank; cost: number }> {
    try {
      const { results, cost } = await this._dataforseoService.googleResults(
        keyword,
        market
      );
      const ordered = sortBy(results, 'position');
      const top = ordered
        .slice(0, 3)
        .map(({ domain, title }) => ({ domain, title }));
      const own = ordered.find(
        (p) => p.domain === domain || p.domain?.endsWith(`.${domain}`)
      );
      const unread = ordered.filter((p) => !p.domain).length;

      return {
        cost,
        rank: own
          ? {
              keyword,
              status: 'ranked',
              position: own.position,
              url: own.url,
              title: own.title,
              top,
            }
          : {
              keyword,
              status: 'not_ranked',
              top,
              ...(unread ? { unread } : {}),
            },
      };
    } catch (err) {
      console.error('A keyword could not be checked on Google:', err);
      return {
        cost: err instanceof DataforseoError ? err.cost : 0,
        rank: { keyword, status: 'failed' },
      };
    }
  }

  // A weekly run is a rank check like any other, under the same limits and
  // charge. Nothing comes back when another sweep took it
  checkRanks(
    org: string,
    { domain, keywords, market }: CheckSeoRanksDto,
    weekly?: SeoRankRun
  ) {
    const { price, failed } = KINDS.ranks;
    return this.run(
      org,
      'ranks',
      { domain, keywords, market },
      keywords.length * price,
      async () => {
        // all at once, so the request lasts as long as its slowest keyword
        const checked = await Promise.all(
          keywords.map((keyword) => this.rank(domain, keyword, market))
        );
        const cost = sumBy(checked, 'cost');
        const delivered = checked.filter(
          (p) => p.rank.status !== 'failed'
        ).length;
        return delivered
          ? {
              result: checked.map((p) => p.rank),
              credits: delivered * price,
              cost,
            }
          : { error: failed, cost };
      },
      {
        claim:
          weekly &&
          ((row) => this._seoRepository.createRunLookup(org, weekly, row)),
      }
    );
  }

  // This month's numbers of a website, or with `history` the past 12 months.
  // Nothing comes back when `allowed` says no, or when another sweep took a
  // weekly update
  async checkWebsite(
    org: string,
    { domain, market }: LoadSeoWebsiteDto,
    history: boolean,
    weekly?: SeoWebsiteRun,
    allowed?: Allowed
  ) {
    const price = SEO_WEBSITE_PRICES[history ? 'history' : 'load'];
    // set when the list of searches of this month was asked for and not read
    let unread: SeoWebsiteLoaded['unread'];
    const lookup = await this.run(
      org,
      'website',
      { domain, market, history },
      price,
      async () => {
        const { months, cost } = history
          ? await this._dataforseoService.websiteHistory(domain, market)
          : await this._dataforseoService.websiteNumbers(domain, market);
        const source = history ? ('history' as const) : ('live' as const);
        // 12 months of zeros tell nothing. One month of them is a real 0 only
        // for a website that had numbers before
        const silent =
          !months.length ||
          (history
            ? months.every((p) => !p.keywords)
            : months.every((p) => !p.keywords && !p.visits) &&
              !(await this._seoRepository.getSiteSnapshots(org, domain, market))
                .length);
        if (silent) {
          return {
            error: history ? NO_WEBSITE_HISTORY : NO_WEBSITE_NUMBERS,
            cost,
          };
        }
        const list = history
          ? undefined
          : await this.nearPageOne(org, { domain, market }, months[0].keywords);
        if (list && !list.searches) {
          unread = { credits: list.credits, price };
        }
        return {
          website: {
            domain,
            market,
            source,
            months,
            next: weekly ? undefined : weekAfter(),
            searches: list?.searches,
          },
          credits: list?.credits ?? price,
          cost: cost + (list?.cost ?? 0),
        };
      },
      {
        claim:
          weekly &&
          ((row) =>
            this._seoRepository.createWebsiteRunLookup(org, weekly, row)),
        allowed,
        cap: history ? KINDS.websiteHistory : undefined,
      }
    );
    return lookup && { ...lookup, unread };
  }

  async getLookups(org: string, kind: SeoLookupKind) {
    this._seoService.assertEnabled(org);
    // before the list, which must show what reading the balance closed
    const credits = await this._seoService.credits(org);
    const lookups = await this._seoRepository.getLookups(org, kind);

    return {
      credits,
      prices: { keywords: KINDS.keywords.price, ranks: KINDS.ranks.price },
      markets: Object.entries(SEO_MARKETS).map(([id, { label }]) => ({
        id,
        label,
      })),
      lookups: lookups.map(({ input, ...lookup }) => ({
        ...lookup,
        input: JSON.parse(input),
      })),
    };
  }

  async getLookup(org: string, id: string) {
    this._seoService.assertEnabled(org);
    await this._seoService.closeCutOffLookups(org);
    const lookup = await this._seoRepository.getLookup(org, id);
    // a website load has no result of this shape to show
    if (!lookup || lookup.kind === 'website') {
      throw new HttpException('Not found', 404);
    }

    const { input, result, ...rest } = lookup;
    return {
      ...rest,
      input: JSON.parse(input),
      result: result ? JSON.parse(result) : null,
    };
  }
}
