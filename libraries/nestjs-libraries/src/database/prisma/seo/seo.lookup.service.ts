import { HttpException, Injectable } from '@nestjs/common';
import { sortBy, sumBy } from 'lodash';
import { SeoRepository } from '@post0/nestjs-libraries/database/prisma/seo/seo.repository';
import {
  SEO_CREDITS_TYPE,
  SeoService,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { SubscriptionService } from '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import {
  DataforseoError,
  DataforseoService,
} from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import {
  CheckSeoRanksDto,
  SearchSeoKeywordsDto,
  SEO_MARKETS,
  SeoKeyword,
  SeoLookupKind,
  SeoMarket,
  SeoRank,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

// A credit covers up to 1 cent of what DataForSEO bills: a keyword search costs
// about 3.6 cents, one keyword's Google results 0.8. price is per search, and
// for ranks per keyword
const KINDS: Record<
  SeoLookupKind,
  { price: number; failed: string; running: string; daily: string }
> = {
  keywords: {
    price: 5,
    failed: 'We could not get keywords this time. You were not charged.',
    running: 'A keyword search is already running. Wait for it to finish.',
    daily: 'You ran a lot of keyword searches today. Try again tomorrow.',
  },
  ranks: {
    price: 1,
    failed: 'We could not check Google this time. You were not charged.',
    running: 'A rank check is already running. Wait for it to finish.',
    daily: 'You ran a lot of rank checks today. Try again tomorrow.',
  },
};
const MAX_PER_DAY = 30;
// a run ends within a minute, one still running after this was cut off
const CUT_OFF_MINUTES = 5;
const CUT_OFF = 'This did not finish. You were not charged.';
const NO_KEYWORDS =
  'We found no keywords with search numbers for this word. You were not charged. Try a shorter or broader word.';
const CANNOT_RUN = 'This cannot be run right now';
const BUSY = 'Something else is being started. Try again in a moment.';

// what a run brought back. One that brought nothing is never paid for
type Delivery = { cost: number } & (
  | { result: SeoKeyword[] | SeoRank[]; credits: number }
  | { error: string }
);

@Injectable()
export class SeoLookupService {
  constructor(
    private _seoRepository: SeoRepository,
    private _seoService: SeoService,
    private _dataforseoService: DataforseoService,
    private _subscriptionService: SubscriptionService
  ) {}

  private end(org: string, id: string, delivery: Delivery) {
    return this._seoRepository.endLookup(
      org,
      id,
      'error' in delivery
        ? {
            status: 'failed',
            error: delivery.error,
            credits: 0,
            cost: delivery.cost,
          }
        : {
            status: 'done',
            result: JSON.stringify(delivery.result),
            credits: delivery.credits,
            cost: delivery.cost,
          }
    );
  }

  // Closes, and gives the credits back for, a run the server stopped in the
  // middle of. Returns the ones still going
  private async stillRunning(org: string) {
    const running = await this._seoRepository.getRunningLookups(org);
    const cutOff = running.filter((p) =>
      this._seoService.olderThan(p, CUT_OFF_MINUTES)
    );
    await Promise.all(
      cutOff.map((p) => this.end(org, p.id, { error: CUT_OFF, cost: 0 }))
    );
    return running.filter((p) => !cutOff.includes(p));
  }

  private async createAndCharge(
    org: string,
    kind: SeoLookupKind,
    input: object,
    credits: number
  ) {
    if ((await this.stillRunning(org)).some((p) => p.kind === kind)) {
      throw new HttpException(KINDS[kind].running, 429);
    }

    if ((await this._seoService.credits(org)).left < credits) {
      throw new HttpException('Not enough credits', 409);
    }

    if ((await this._seoService.countToday(`seo_${kind}`, org)) > MAX_PER_DAY) {
      throw new HttpException(KINDS[kind].daily, 429);
    }

    const lookup = await this._seoRepository.createLookup(org, {
      kind,
      input: JSON.stringify(input),
      credits,
    });

    try {
      // the row's id is the id of the charge, which is how it is settled
      await this._subscriptionService.chargeCredits(
        lookup.id,
        org,
        SEO_CREDITS_TYPE,
        credits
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
    kind: SeoLookupKind,
    input: object,
    credits: number,
    work: () => Promise<Delivery>
  ) {
    this._seoService.assertEnabled();
    if (!this._dataforseoService.enabled()) {
      throw new HttpException(CANNOT_RUN, 503);
    }

    const { id } = await this._seoService.withStartLock(org, BUSY, () =>
      this.createAndCharge(org, kind, input, credits)
    );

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
    await this.end(org, id, delivery);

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
          : { keyword, status: 'not_ranked', top },
      };
    } catch (err) {
      console.error('A keyword could not be checked on Google:', err);
      return {
        cost: err instanceof DataforseoError ? err.cost : 0,
        rank: { keyword, status: 'failed' },
      };
    }
  }

  checkRanks(org: string, { domain, keywords, market }: CheckSeoRanksDto) {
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
      }
    );
  }

  async getLookups(org: string, kind: SeoLookupKind) {
    this._seoService.assertEnabled();
    await this.stillRunning(org);
    const [credits, lookups] = await Promise.all([
      this._seoService.credits(org),
      this._seoRepository.getLookups(org, kind),
    ]);

    return {
      credits,
      prices: { keywords: KINDS.keywords.price, ranks: KINDS.ranks.price },
      markets: Object.entries(SEO_MARKETS).map(([id, { label }]) => ({
        id,
        label,
      })),
      lookups: lookups.map(({ input, result, ...lookup }) => {
        const rows: (SeoKeyword | SeoRank)[] = JSON.parse(result || '[]');
        return {
          ...lookup,
          input: JSON.parse(input),
          // keywords that came back, and for ranks how many the site shows for
          delivered: rows.filter(
            (p) => !('status' in p) || p.status !== 'failed'
          ).length,
          ranked: rows.filter((p) => 'status' in p && p.status === 'ranked')
            .length,
        };
      }),
    };
  }

  async getLookup(org: string, id: string) {
    this._seoService.assertEnabled();
    await this.stillRunning(org);
    const lookup = await this._seoRepository.getLookup(org, id);
    if (!lookup) {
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
