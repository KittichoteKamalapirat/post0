import { Injectable } from '@nestjs/common';
import { orderBy, sortBy, sum, uniqBy } from 'lodash';
import {
  SEO_INTENTS,
  SEO_MARKETS,
  SEO_RANK_DEPTH,
  SeoEngine,
  SeoKeyword,
  SeoMarket,
  SeoSite,
  SeoWebsiteNumbers,
  SeoWebsiteSearch,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import type { TrendPeriod } from '@post0/nestjs-libraries/dtos/tools/rising.topics.dto';

// code is the HTTP status, DataForSEO's status code, or 0 when nothing came back.
// cost is what the provider said it billed, a call that timed out may have been
// billed without saying so. free is true only when it answered that it billed
// nothing
export class DataforseoError extends Error {
  constructor(
    message: string,
    readonly code: number,
    readonly cost = 0,
    readonly free = false
  ) {
    super(message);
    this.name = 'DataforseoError';
  }
}

export type SeoWebsiteMonth = SeoWebsiteNumbers & {
  // the first day of the month, UTC
  month: Date;
};

// how far back the history of a website's numbers goes, this month included
export const WEBSITE_MONTHS = 12;

// Labs bills each row, so the list of a website's searches is short
const WEBSITE_SEARCHES = 50;

export type DataforseoTask = {
  id: string;
  statusCode: number;
  statusMessage: string;
  cost: number;
  result: any[] | null;
};

export type AiCitation = {
  url: string;
  domain: string;
  title: string | null;
  position: number;
};

export type AiAnswer =
  | { state: 'pending' }
  | {
      state: 'answered';
      answer: string;
      citations: AiCitation[];
      cost?: number;
    }
  | {
      state: 'no_answer' | 'failed';
      answer: null;
      citations: AiCitation[];
      cost?: number;
    };

// growth is in percent, against the time before
export type RisingSearch = { query: string; growth: number };

export type SerpResult = SeoSite & { position: number; url: string | null };

type Reading =
  | { state: 'answered'; answer: string; sources: any[] }
  | { state: 'no_answer' | 'failed' };

// The LLM scrapers always answer, so nothing to read means something broke
const readScraper = (result: any): Reading =>
  typeof result?.markdown === 'string' && result.markdown.trim()
    ? {
        state: 'answered',
        answer: result.markdown,
        sources: result.sources || [],
      }
    : { state: 'failed' };

// Google often shows no AI Overview, which is not a failure
const readAiOverview = (result: any): Reading => {
  if (!Array.isArray(result?.items)) {
    return { state: 'failed' };
  }

  const overview = result.items.find((p: any) => p?.type === 'ai_overview');
  if (!overview?.markdown) {
    return { state: 'no_answer' };
  }

  return {
    state: 'answered',
    answer: overview.markdown,
    sources: [
      ...(overview.references || []),
      ...(overview.items || []).flatMap((p: any) => p?.references || []),
    ],
  };
};

const AI_ENDPOINTS: Record<
  SeoEngine,
  {
    path: string;
    task?: Record<string, unknown>;
    read: (result: any) => Reading;
  }
> = {
  chatgpt: {
    path: '/v3/ai_optimization/chat_gpt/llm_scraper',
    read: readScraper,
  },
  gemini: {
    path: '/v3/ai_optimization/gemini/llm_scraper',
    read: readScraper,
  },
  google_ai_overview: {
    path: '/v3/serp/google/organic',
    task: {
      depth: 10,
      load_async_ai_overview: true,
      // without it a cited page can come back wrapped in a google.com link
      resolve_goto_urls: true,
    },
    read: readAiOverview,
  },
};

const UNITED_STATES = 2840;
const OK = 20000;
const TASK_CREATED = 20100;
// created, handed to a worker, in the queue
const TASK_IN_PROGRESS = [TASK_CREATED, 40601, 40602];
// Someone is waiting on both. Submissions go out at once, and so do reads, so
// each lasts as long as one call. The SEO locks are sized on these two
const SUBMIT_TIMEOUT = 20 * 1000;
const READ_TIMEOUT = 8 * 1000;
const LABS_TIMEOUT = 20 * 1000;
// DataForSEO says a live answer can take 120 seconds. Nobody may wait for it
// inside a request
const LIVE_ANSWER_TIMEOUT = 130 * 1000;
// A rank check can first spend READ_TIMEOUT on an old AI check, and nginx gives
// a request 60 seconds
const SERP_TIMEOUT = 50 * 1000;
const TREND_RANGES: Record<TrendPeriod, string> = {
  30: 'past_30_days',
  90: 'past_90_days',
  365: 'past_12_months',
};
const TRENDS_TIMEOUT = 50 * 1000;
// Labs bills each task and each row
const KEYWORDS_PER_SOURCE = 50;
const MAX_KEYWORDS = 80;
const MAX_TEXT_LENGTH = 300;
export const MAX_URL_LENGTH = 2000;

// Postgres text columns refuse NUL, which scraped pages can carry
const withoutNul = (text: string) => text.replace(/\0/g, '');

// DataForSEO decodes %-escapes in keywords
const literal = (keyword: string) =>
  keyword.replace(/%/g, '%25').replace(/\+/g, '%2B');

// Google Trends refuses these characters, and a comma would split the words
const forTrends = (keyword: string) =>
  literal(
    keyword
      .replace(/[<>\\|"\-+=~!:*()[\]{},]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );

export const shortText = (value: unknown) =>
  typeof value === 'string' && value.trim()
    ? withoutNul(value)
        .slice(0, MAX_TEXT_LENGTH)
        .replace(/[\uD800-\uDBFF]$/, '')
    : null;

const numberOrNull = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

// null for a row that does not say how many searches, or that has searches and
// not one word on where they rank
const websiteNumbers = (metrics: any): SeoWebsiteNumbers | null => {
  const organic = metrics?.organic;
  const keywords = numberOrNull(organic?.count);
  const visits = numberOrNull(organic?.etv);
  if (keywords === null || visits === null) {
    return null;
  }

  // a position that was left out is not a 0
  const at = (...buckets: string[]) => {
    const counts = buckets.map((bucket) => numberOrNull(organic[bucket]));
    return counts.includes(null) ? null : sum(counts);
  };
  const positions = {
    top3: at('pos_1', 'pos_2_3'),
    from4To10: at('pos_4_10'),
    from11To20: at('pos_11_20'),
    from21To100: at(
      'pos_21_30',
      'pos_31_40',
      'pos_41_50',
      'pos_51_60',
      'pos_61_70',
      'pos_71_80',
      'pos_81_90',
      'pos_91_100'
    ),
  };
  if (keywords && Object.values(positions).every((p) => p === null)) {
    return null;
  }

  return { keywords, ...positions, visits: Math.round(visits) };
};

const searchFrom = (item: any): SeoWebsiteSearch | null => {
  const keyword = shortText(item?.keyword_data?.keyword);
  const volume = numberOrNull(item?.keyword_data?.keyword_info?.search_volume);
  const found = item?.ranked_serp_element?.serp_item;
  const position = numberOrNull(found?.rank_group);
  if (!keyword || volume === null || !position) {
    return null;
  }
  const url = webUrl(found.url);
  return {
    keyword,
    position,
    volume,
    url: url && url.href.length <= MAX_URL_LENGTH ? url.href : null,
  };
};

const firstOfMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month - 1, 1));

// An answer is a few thousand characters. One far longer is stored, matched and
// drawn only up to here
const MAX_ANSWER_LENGTH = 20000;

const capped = (text: string) => {
  if (text.length <= MAX_ANSWER_LENGTH) {
    return text;
  }
  const head = text.slice(0, MAX_ANSWER_LENGTH + 1);
  const space = Math.max(head.lastIndexOf(' '), head.lastIndexOf('\n'));
  // half a word could pass for a name, and half a character is not valid text
  return space > 0
    ? head.slice(0, space)
    : head.slice(0, MAX_ANSWER_LENGTH).replace(/[\uD800-\uDBFF]$/, '');
};

const webUrl = (value: unknown) => {
  if (typeof value !== 'string') {
    return null;
  }
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
};

// Adapted from OpenSEO (MIT), Copyright (c) 2026 Ben Senescu, see
// database/prisma/seo/OPENSEO-LICENSE
const citationsFrom = (sources: any[]) => {
  const found = new Map<string, AiCitation>();
  for (const source of sources) {
    const url = webUrl(source?.url);
    if (!url) {
      continue;
    }
    url.hash = '';
    // a copy, because deleting while reading the live list skips the next one
    for (const key of Array.from(url.searchParams.keys())) {
      if (/^(utm_.*|gclid|fbclid|msclkid)$/i.test(key)) {
        url.searchParams.delete(key);
      }
    }
    const title =
      typeof source.title === 'string' ? withoutNul(source.title) : null;
    const known = found.get(url.href);
    if (known) {
      known.title ||= title;
      continue;
    }
    found.set(url.href, {
      url: url.href,
      domain: url.hostname.replace(/^www\./, ''),
      title,
      position: found.size + 1,
    });
  }

  return [...found.values()];
};

const keywordFrom = (item: any): SeoKeyword | null => {
  const keyword = shortText(item?.keyword);
  const volume = numberOrNull(item?.keyword_info?.search_volume);
  if (!keyword || !volume || volume < 0) {
    return null;
  }
  return {
    keyword,
    volume,
    difficulty: numberOrNull(item.keyword_properties?.keyword_difficulty),
    intent:
      SEO_INTENTS.find((p) => p === item.search_intent_info?.main_intent) ??
      null,
    cpc: numberOrNull(item.keyword_info.cpc),
  };
};

// Adapted from OpenSEO (MIT), Copyright (c) 2026 Ben Senescu, see
// database/prisma/seo/OPENSEO-LICENSE
// A result Google wrapped in a google.com/goto redirect, and DataForSEO could
// not follow, still names its site in the breadcrumb
const pageOf = (item: any) => {
  const url = webUrl(item.url);
  if (
    url?.pathname !== '/goto' ||
    !/^(www\.)?google\.[a-z.]+$/.test(url.hostname)
  ) {
    return { url, site: url };
  }
  const breadcrumb = String(item.breadcrumb || '');
  return { url: null, site: webUrl(breadcrumb.split('\u203a')[0].trim()) };
};

const organicResults = (items: any[]): SerpResult[] =>
  items
    .filter(
      (item) => item?.type === 'organic' && item.rank_group <= SEO_RANK_DEPTH
    )
    .map((item) => {
      const { url, site } = pageOf(item);
      return {
        position: item.rank_group,
        domain: site?.hostname.replace(/^www\./, '') ?? null,
        url: url && url.href.length <= MAX_URL_LENGTH ? url.href : null,
        title: shortText(item.title),
      };
    });

const answerFrom = (
  reading: Reading,
  cost: number
): Exclude<AiAnswer, { state: 'pending' }> => {
  const charged = cost > 0 ? { cost } : {};
  return reading.state === 'answered'
    ? {
        state: reading.state,
        answer: capped(withoutNul(reading.answer)),
        citations: citationsFrom(reading.sources),
        ...charged,
      }
    : { state: reading.state, answer: null, citations: [], ...charged };
};

@Injectable()
export class DataforseoService {
  enabled() {
    return (
      !!process.env.DATAFORSEO_LOGIN && !!process.env.DATAFORSEO_PASSWORD
    );
  }

  // One task per call. Never retried: a task_post, or any call that timed out,
  // may already be billed
  post(path: string, task: object, options?: { timeout?: number }) {
    return this.request('POST', path, [task], options);
  }

  get(path: string, options?: { timeout?: number }) {
    return this.request('GET', path, undefined, options);
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    body?: object[],
    { timeout = 60 * 1000 } = {}
  ): Promise<DataforseoTask> {
    const host = process.env.DATAFORSEO_URL || 'https://api.dataforseo.com';
    const auth = Buffer.from(
      `${process.env.DATAFORSEO_LOGIN}:${process.env.DATAFORSEO_PASSWORD}`
    ).toString('base64');

    let response: Response | undefined;
    let data: any;
    try {
      response = await fetch(`${host}${path}`, {
        method,
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(timeout),
      });
      data = await response.json();
    } catch (err: any) {
      // an error page is not JSON, its status still says what happened
      if (!response || response.ok) {
        throw new DataforseoError(
          `DataForSEO ${path}: ${err?.message || err}`,
          response?.status || 0
        );
      }
    }

    const task = data?.tasks?.[0];
    const reported = task?.cost ?? data?.cost;
    const cost: number = reported ?? 0;
    if (!response.ok || data?.status_code !== OK || !task) {
      throw new DataforseoError(
        `DataForSEO ${path}: ${response.status} ${data?.status_code || ''} ${
          data?.status_message || ''
        }`,
        (response.ok && data?.status_code) || response.status,
        cost,
        reported === 0
      );
    }

    return {
      id: task.id,
      statusCode: task.status_code,
      statusMessage: task.status_message,
      cost,
      result: task.result ?? null,
    };
  }

  async submitAiAnswer(engine: SeoEngine, question: string, tag: string) {
    const { path, task } = AI_ENDPOINTS[engine];
    const created = await this.post(
      `${path}/task_post`,
      {
        keyword: literal(question),
        location_code: UNITED_STATES,
        language_code: 'en',
        tag,
        ...task,
      },
      { timeout: SUBMIT_TIMEOUT }
    );

    if (created.statusCode !== TASK_CREATED || !created.id) {
      throw new DataforseoError(
        `DataForSEO refused the question: ${created.statusCode} ${created.statusMessage}`,
        created.statusCode,
        created.cost
      );
    }

    return { taskId: created.id, cost: created.cost };
  }

  // Free to call, the question was paid for when it was submitted
  async readAiAnswer(engine: SeoEngine, taskId: string): Promise<AiAnswer> {
    const { path, read } = AI_ENDPOINTS[engine];
    const task = await this.get(
      `${path}/task_get/advanced/${encodeURIComponent(taskId)}`,
      { timeout: READ_TIMEOUT }
    );
    if (TASK_IN_PROGRESS.includes(task.statusCode)) {
      return { state: 'pending' };
    }

    // "No Search Results" is an empty page, not a failure
    const reading: Reading = /no search results/i.test(task.statusMessage || '')
      ? { state: 'no_answer' }
      : task.statusCode === OK
      ? read(task.result?.[0])
      : { state: 'failed' };

    return answerFrom(reading, task.cost);
  }

  // Asked and answered in one call, at about three times the price of a queued
  // question
  async liveAiAnswer(engine: SeoEngine, question: string) {
    const { path, task, read } = AI_ENDPOINTS[engine];
    const { result, cost } = await this.live(
      `${path}/live/advanced`,
      {
        keyword: literal(question),
        location_code: UNITED_STATES,
        language_code: 'en',
        ...task,
      },
      LIVE_ANSWER_TIMEOUT
    );
    return answerFrom(read(result), cost);
  }

  // A live task answers in the same call
  private async live(path: string, task: object, timeout: number) {
    const done = await this.post(path, task, { timeout });
    // an empty page of results, billed like any other
    if (/no search results/i.test(done.statusMessage || '')) {
      return { result: { items: [] as any[] }, cost: done.cost };
    }
    if (done.statusCode !== OK) {
      throw new DataforseoError(
        `DataForSEO ${path}: ${done.statusCode} ${done.statusMessage}`,
        done.statusCode,
        done.cost,
        done.cost === 0
      );
    }
    return { result: done.result?.[0], cost: done.cost };
  }

  // The months read from the rows of a website's numbers. Rows that are there
  // and cannot be read are our failure to tell, not news about the website
  private async websiteMonths(
    path: string,
    domain: string,
    market: SeoMarket,
    monthOf: (row: any) => Date | null,
    options: object = {}
  ) {
    const { locationCode, languageCode } = SEO_MARKETS[market];
    const { result, cost } = await this.live(
      `/v3/dataforseo_labs/google/${path}/live`,
      {
        target: domain,
        location_code: locationCode,
        language_code: languageCode,
        ...options,
      },
      LABS_TIMEOUT
    );

    // null is the provider having no rows for the website
    const items = result?.items;
    const rows = (Array.isArray(items) ? items : []).map((row: any) => ({
      month: monthOf(row),
      numbers: websiteNumbers(row?.metrics),
      searches: row?.metrics?.organic?.count,
    }));
    const months = rows.flatMap(({ month, numbers }) =>
      month && numbers ? [{ month, ...numbers }] : []
    );
    if (
      items !== null &&
      (!Array.isArray(items) ||
        (rows.length && !months.length) ||
        rows.some(({ numbers, searches }) => !numbers && searches > 0))
    ) {
      throw new DataforseoError(
        `DataForSEO ${path}: no numbers could be read`,
        0,
        cost
      );
    }
    return { months: sortBy(months, 'month') as SeoWebsiteMonth[], cost };
  }

  // the website's numbers as they are now, counted for the month they are
  // asked in
  async websiteNumbers(domain: string, market: SeoMarket) {
    const now = new Date();
    const month = firstOfMonth(now.getUTCFullYear(), now.getUTCMonth() + 1);
    const { months, cost } = await this.websiteMonths(
      'domain_rank_overview',
      domain,
      market,
      (row) => (row ? month : null)
    );
    return { months: months.slice(0, 1), cost };
  }

  // one row of numbers a month, oldest first
  async websiteHistory(domain: string, market: SeoMarket) {
    const now = new Date();
    const from = firstOfMonth(
      now.getUTCFullYear(),
      now.getUTCMonth() + 2 - WEBSITE_MONTHS
    );
    return this.websiteMonths(
      'historical_rank_overview',
      domain,
      market,
      (row) =>
        Number.isInteger(row?.year) &&
        Number.isInteger(row?.month) &&
        row.month >= 1 &&
        row.month <= 12
          ? firstOfMonth(row.year, row.month)
          : null,
      { date_from: from.toISOString().slice(0, 10) }
    );
  }

  // The searches a website shows up for below page 1, those nearest to it
  // first. The searches named in asked come back wherever they rank now
  async websiteSearches(
    domain: string,
    market: SeoMarket,
    asked: string[] = []
  ) {
    const { locationCode, languageCode } = SEO_MARKETS[market];
    const path = '/v3/dataforseo_labs/google/ranked_keywords/live';
    const position = 'ranked_serp_element.serp_item.rank_group';
    const volume = 'keyword_data.keyword_info.search_volume';
    const below = [
      [position, '>=', 11],
      'and',
      [position, '<=', 100],
      'and',
      [volume, '>', 0],
    ];
    const { result, cost } = await this.live(
      path,
      {
        target: domain,
        location_code: locationCode,
        language_code: languageCode,
        item_types: ['organic'],
        ignore_synonyms: true,
        include_clickstream_data: false,
        limit: WEBSITE_SEARCHES,
        filters: asked.length
          ? [below, 'or', ['keyword_data.keyword', 'in', asked]]
          : below,
        order_by: [`${position},asc`, `${volume},desc`],
      },
      LABS_TIMEOUT
    );

    // null is the provider having no rows for the website
    const items = result?.items;
    const rows: any[] = Array.isArray(items) ? items : [];
    const searches = rows
      .map(searchFrom)
      .filter((p): p is SeoWebsiteSearch => !!p);
    if (
      items !== null &&
      (!Array.isArray(items) || (rows.length && !searches.length))
    ) {
      throw new DataforseoError(
        `DataForSEO ${path}: no searches could be read`,
        0,
        cost
      );
    }

    return {
      searches: uniqBy(
        orderBy(searches, ['position', 'volume'], ['asc', 'desc']),
        'keyword'
      ),
      cost,
    };
  }

  // Two sources at once: searches that contain the seed, and searches from the
  // same categories. One that fails still leaves the other's keywords
  async keywordIdeas(seed: string, market: SeoMarket) {
    const { locationCode, languageCode } = SEO_MARKETS[market];
    const options = {
      location_code: locationCode,
      language_code: languageCode,
      limit: KEYWORDS_PER_SOURCE,
      include_clickstream_data: false,
      include_serp_info: false,
      ignore_synonyms: true,
    };
    const calls = await Promise.allSettled([
      this.live(
        '/v3/dataforseo_labs/google/keyword_suggestions/live',
        {
          keyword: literal(seed),
          ...options,
          include_seed_keyword: true,
          exact_match: false,
        },
        LABS_TIMEOUT
      ),
      this.live(
        '/v3/dataforseo_labs/google/keyword_ideas/live',
        { keywords: [literal(seed)], ...options, closely_variants: false },
        LABS_TIMEOUT
      ),
    ]);

    let cost = 0;
    // suggestions first, so a keyword both sources hold counts as one of theirs
    const sources: SeoKeyword[][] = [];
    for (const call of calls) {
      if (call.status === 'rejected') {
        console.error(call.reason);
        cost += call.reason instanceof DataforseoError ? call.reason.cost : 0;
        continue;
      }
      cost += call.value.cost;
      // the seed's own numbers come beside the rows, not among them
      sources.push(
        orderBy(
          [
            call.value.result?.seed_keyword_data,
            ...(call.value.result?.items || []),
          ]
            .map(keywordFrom)
            .filter((p): p is SeoKeyword => !!p),
          'volume',
          'desc'
        )
      );
    }
    // with a source gone, no rows does not mean the word finds nothing
    if (!sources.flat().length && calls.some((p) => p.status === 'rejected')) {
      throw new DataforseoError('DataForSEO gave no keywords', 0, cost);
    }

    // The customer's own word leads. Searches that contain it come before the
    // ones from its categories, which drift far from it ("faa web scheduler"
    // for "social media scheduler")
    const isSeed = (p: SeoKeyword) =>
      p.keyword.toLowerCase() === seed.toLowerCase();
    const keywords = uniqBy(sources.flat(), (p) => p.keyword.toLowerCase());
    return {
      keywords: orderBy(keywords, isSeed, 'desc').slice(0, MAX_KEYWORDS),
      cost,
    };
  }

  // What people who search YouTube for a word also search for, in a period:
  // the searches that grew most, and the ones that are always popular
  async youtubeTrends(
    keyword: string,
    period: TrendPeriod,
    market?: SeoMarket
  ) {
    const path = '/v3/keywords_data/google_trends/explore/live';
    const { result, cost } = await this.live(
      path,
      {
        keywords: [forTrends(keyword)],
        type: 'youtube',
        time_range: TREND_RANGES[period],
        item_types: ['google_trends_queries_list'],
        ...(market
          ? {
              location_code: SEO_MARKETS[market].locationCode,
              language_code: SEO_MARKETS[market].languageCode,
            }
          : {}),
      },
      TRENDS_TIMEOUT
    );
    if (!result) {
      throw new DataforseoError(
        `DataForSEO ${path}: no trends came back`,
        0,
        cost
      );
    }

    // a niche few people search for has no list, or an empty one
    const lists = result.items?.find(
      (p: any) => p?.type === 'google_trends_queries_list'
    )?.data;
    const rising: RisingSearch[] = (lists?.rising || []).flatMap((p: any) => {
      const query = shortText(p?.query);
      const growth = numberOrNull(p?.value);
      return query && growth ? [{ query, growth }] : [];
    });
    const top: string[] = (lists?.top || []).flatMap(
      (p: any) => shortText(p?.query) || []
    );
    return { rising: orderBy(rising, 'growth', 'desc'), top, cost };
  }

  // Google's organic results for a keyword, down to position 30
  async googleResults(keyword: string, market: SeoMarket) {
    const { locationCode, languageCode } = SEO_MARKETS[market];
    const path = '/v3/serp/google/organic/live/advanced';
    const { result, cost } = await this.live(
      path,
      {
        keyword: literal(keyword),
        location_code: locationCode,
        language_code: languageCode,
        device: 'desktop',
        os: 'windows',
        depth: SEO_RANK_DEPTH,
        // no resolve_goto_urls: it adds up to 40 seconds, and the two real
        // checks made with it both ran past the timeout
      },
      SERP_TIMEOUT
    );
    if (!Array.isArray(result?.items)) {
      throw new DataforseoError(
        `DataForSEO ${path}: no results page came back`,
        0,
        cost
      );
    }
    return { results: organicResults(result.items), cost };
  }
}
