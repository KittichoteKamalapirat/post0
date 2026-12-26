import { Injectable } from '@nestjs/common';
import { SeoEngine } from '@post0/nestjs-libraries/dtos/seo/seo.dto';

// code is the HTTP status, DataForSEO's status code, or 0 when nothing came back.
// cost is what the provider said it billed, a call that timed out may have been
// billed without saying so
export class DataforseoError extends Error {
  constructor(
    message: string,
    readonly code: number,
    readonly cost = 0
  ) {
    super(message);
    this.name = 'DataforseoError';
  }
}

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
// Someone is waiting on both. Submissions go out at once, so a start takes about
// this long at worst, and reads end inside the 10 seconds of a round's lock
const SUBMIT_TIMEOUT = 20 * 1000;
const READ_TIMEOUT = 8 * 1000;

// Postgres text columns refuse NUL, which scraped pages can carry
const withoutNul = (text: string) => text.replace(/\0/g, '');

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
    const cost: number = task?.cost ?? data?.cost ?? 0;
    if (!response.ok || data?.status_code !== OK || !task) {
      throw new DataforseoError(
        `DataForSEO ${path}: ${response.status} ${data?.status_code || ''} ${
          data?.status_message || ''
        }`,
        (response.ok && data?.status_code) || response.status,
        cost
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
        // DataForSEO decodes %-escapes in keywords
        keyword: question.replace(/%/g, '%25').replace(/\+/g, '%2B'),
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

    const charged = task.cost > 0 ? { cost: task.cost } : {};
    return reading.state === 'answered'
      ? {
          state: reading.state,
          answer: capped(withoutNul(reading.answer)),
          citations: citationsFrom(reading.sources),
          ...charged,
        }
      : { state: reading.state, answer: null, citations: [], ...charged };
  }
}
