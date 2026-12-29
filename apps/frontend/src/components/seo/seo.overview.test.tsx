import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  SeoChanges,
  SeoPlan,
  SeoPlanItem,
  SeoTrends,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { Seo } from './seo';

const api = vi.hoisted(() => ({
  request: vi.fn(),
  compose: vi.fn(),
  createEnabled: true,
}));
const nav = vi.hoisted(() => {
  let search = '';
  const listeners = new Set<() => void>();
  return {
    get: () => search,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    push: (url: string) => {
      search = url.split('?')[1] ?? '';
      listeners.forEach((listener) => listener());
    },
  };
});

vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => api.request,
}));
vi.mock(
  '@post0/frontend/components/launches/helpers/use.open.composer',
  () => ({ useOpenComposer: () => api.compose })
);
vi.mock('@post0/react/helpers/variable.context', () => ({
  useVariables: () => ({ createEnabled: api.createEnabled }),
}));
vi.mock('@post0/react/helpers/delete.dialog', () => ({
  deleteDialog: vi.fn(),
}));
vi.mock('@post0/frontend/components/layout/new-modal', () => ({
  useDecisionModal: () => ({ open: vi.fn() }),
  useModals: () => ({ openModal: vi.fn() }),
}));
vi.mock('@post0/frontend/components/layout/user.context', () => ({
  useUser: () => ({ role: 'ADMIN', seoEnabled: true }),
}));
vi.mock('@post0/frontend/components/billing/post0.paywall', () => ({
  usePost0Paywall: (): undefined => undefined,
}));
vi.mock('@post0/react/toaster/toaster', () => ({
  useToaster: () => ({ show: vi.fn() }),
}));
vi.mock('next/navigation', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useRouter: () => ({ push: nav.push }),
    useSearchParams: () =>
      new URLSearchParams(useSyncExternalStore(nav.subscribe, nav.get)),
  };
});
vi.mock('@post0/react/translation/get.transation.service.client', async () => {
  const { createInstance } = await import('i18next');
  const en = await import(
    '@post0/react/translation/locales/en/translation.json'
  );
  const i18n = createInstance();
  await i18n.init({
    lng: 'en',
    resources: { en: { translation: en.default } },
  });
  const t = (...args: any[]) => (i18n.t as any)(...args);
  return { useT: () => t };
});

const NONE: SeoChanges = { previous: null, first: null };
const PRICES = { load: 4, history: 17 };

const month = (value: string, keywords: number, visits: number) => ({
  month: `${value}-01T00:00:00.000Z`,
  keywords,
  top3: 4,
  from4To10: 11,
  from11To20: 20,
  from21To100: keywords - 35,
  visits,
});

const nothing = (patch: Partial<SeoTrends> = {}): SeoTrends => ({
  hasData: false,
  credits: { left: 300, limit: 300, monthly: true },
  ai: { brand: null, points: [], change: NONE, paused: null },
  ranks: { domain: null, points: [], change: NONE, paused: null },
  website: {
    site: null,
    points: [],
    change: { keywords: NONE, visits: NONE },
    updatedAt: null,
    weekly: {
      on: false,
      available: false,
      nextRunAt: null,
      skipped: null,
      skippedAt: null,
    },
    prices: PRICES,
    enabled: true,
    suggested: null,
  },
  audit: { domain: null, points: [], change: NONE },
  ...patch,
});

const website = (
  patch: Partial<SeoTrends['website']> = {}
): SeoTrends['website'] => ({
  site: { domain: 'acme.com', market: 'gb' },
  points: [
    month('2026-10', 900, 100),
    month('2026-11', 1222, 250),
    month('2026-12', 1234, 230),
  ],
  change: {
    keywords: {
      previous: { by: 12, since: '2026-11-01T00:00:00.000Z' },
      first: { by: 334, since: '2026-10-01T00:00:00.000Z' },
    },
    visits: {
      previous: { by: -20, since: '2026-11-01T00:00:00.000Z' },
      first: { by: 130, since: '2026-10-01T00:00:00.000Z' },
    },
  },
  updatedAt: '2026-12-22T09:00:00.000Z',
  weekly: {
    on: false,
    available: true,
    nextRunAt: null,
    skipped: null,
    skippedAt: null,
  },
  prices: PRICES,
  enabled: true,
  suggested: { domain: 'acme.com', market: 'gb' },
  ...patch,
});

const full = (patch: Partial<SeoTrends> = {}): SeoTrends =>
  nothing({
    hasData: true,
    ai: {
      brand: 'Acme',
      points: [
        { date: '2026-12-08T06:00:00.000Z', score: 30 },
        { date: '2026-12-15T06:00:00.000Z', score: 37 },
        { date: '2026-12-22T06:00:00.000Z', score: 42 },
      ],
      change: {
        previous: { by: 5, since: '2026-12-15T06:00:00.000Z' },
        first: { by: 12, since: '2026-12-08T06:00:00.000Z' },
      },
      paused: null,
    },
    ranks: {
      domain: 'acme.com',
      points: [
        {
          date: '2026-12-15T07:00:00.000Z',
          top10: 2,
          checked: 4,
          found: 4,
          averagePosition: 12.5,
        },
        {
          date: '2026-12-22T07:00:00.000Z',
          top10: 3,
          checked: 4,
          found: 4,
          averagePosition: 8.3,
        },
      ],
      change: {
        previous: { by: 1, since: '2026-12-15T07:00:00.000Z' },
        first: { by: 1, since: '2026-12-15T07:00:00.000Z' },
      },
      paused: null,
    },
    website: website(),
    audit: {
      domain: 'acme.com',
      points: [
        { date: '2026-11-03T06:00:00.000Z', score: 80 },
        { date: '2026-12-20T06:00:00.000Z', score: 76 },
      ],
      change: {
        previous: { by: -4, since: '2026-11-03T06:00:00.000Z' },
        first: { by: -4, since: '2026-11-03T06:00:00.000Z' },
      },
    },
    ...patch,
  });

const ITEMS: Record<string, SeoPlanItem> = {
  compare: {
    kind: 'compare',
    brand: 'Acme',
    rival: 'Buffer',
    rivalCount: 5,
    ownCount: 0,
    answered: 6,
    key: 'compare:buffer',
    source: 'ai',
  },
  answer: {
    kind: 'answer',
    brand: 'Acme',
    question: 'schedule posts from ChatGPT',
    instead: ['Buffer', 'Later'],
    key: 'answer:schedule posts from ChatGPT',
    source: 'ai',
  },
  pageTwo: {
    kind: 'page_two',
    keyword: 'schedule reels free',
    domain: 'acme.com',
    market: 'gb',
    position: 24,
    volume: 1300,
    listedAt: '2026-12-22T09:00:00.000Z',
    key: 'page_two:acme.com:gb:schedule reels free',
    source: 'google',
  },
  rankFell: {
    kind: 'rank_fell',
    market: 'gb',
    keyword: 'social scheduler',
    domain: 'acme.com',
    previous: 8,
    position: null,
    checkedAt: '2026-12-22T07:00:00.000Z',
    key: 'rank_fell:acme.com:social scheduler',
    source: 'google',
  },
  fixSite: {
    kind: 'fix_site',
    issue: 'title_long',
    severity: 'warning',
    domain: 'acme.com',
    pages: 8,
    checkedAt: '2026-12-20T06:00:00.000Z',
    key: 'fix_site:acme.com:title_long',
    source: 'site',
  },
};

const COMPARE = 'Make a video that compares Acme and Buffer';
const PAGE_TWO = 'Get "schedule reels free" onto page 1';
// rows go back 8 weeks, and one can be a minute old
const RESULTS = 'Did the work help?';
const UNREAD =
  'We could not read your searches this time. We charged 2 credits, not 4.';

const plan = (patch: Partial<SeoPlan> = {}): SeoPlan => ({
  next: [ITEMS.compare, ITEMS.pageTwo, ITEMS.fixSite],
  more: [ITEMS.answer, ITEMS.rankFell],
  done: [],
  detail: { ai: null, ranks: null, searches: null, audit: null },
  ...patch,
});

const detail: SeoPlan['detail'] = {
  ai: {
    askedAt: '2026-12-22T06:00:00.000Z',
    questions: [
      {
        question: 'best social scheduler',
        named: 0,
        answered: 3,
        rivals: ['Buffer', 'Later'],
      },
      {
        question: 'post one video everywhere',
        named: 1,
        answered: 3,
        rivals: ['Publer'],
      },
      {
        question: 'schedule from a chat',
        named: 0,
        answered: 3,
        rivals: [],
      },
    ],
  },
  ranks: {
    domain: 'acme.com',
    checkedAt: '2026-12-22T07:00:00.000Z',
    keywords: [
      { keyword: 'acme', status: 'ranked', position: 1 },
      { keyword: 'social scheduler', status: 'not_ranked', position: null },
      { keyword: 'reels planner', status: 'failed', position: null },
    ],
  },
  searches: {
    listedAt: '2026-12-22T09:00:00.000Z',
    rows: [24, 31, 47, 52, 60, 71, 88].map((position) => ({
      keyword: `search at ${position}`,
      position,
      volume: position === 24 ? 480 : 90,
    })),
  },
  audit: {
    domain: 'acme.com',
    checkedAt: '2026-12-20T06:00:00.000Z',
    issues: [
      { issue: 'title_long', severity: 'warning', pages: 8 },
      { issue: 'sitemap_none', severity: 'warning', pages: 0 },
    ],
  },
};

const day = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

const reply = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

let state: {
  trends: () => Promise<unknown>;
  load: () => Promise<unknown>;
  weekly: () => Promise<unknown>;
  plan: () => Promise<unknown>;
  done: () => Promise<unknown>;
};

const sent = (method: string, to = '/seo/overview/site') =>
  api.request.mock.calls
    .filter(([path, options]) => path === to && options?.method === method)
    .map(([, options]) => JSON.parse(options.body));
const sentHistory = () => sent('POST', '/seo/overview/site/history');
const reads = () =>
  api.request.mock.calls.filter(([path]) => path === '/seo/overview').length;
const planReads = () =>
  api.request.mock.calls.filter(([path]) => path === '/seo/plan').length;
const undone = () =>
  api.request.mock.calls
    .filter(([, options]) => options?.method === 'DELETE')
    .map(([path]) => path);

const serve = (trends: SeoTrends) => {
  state.trends = () => reply(trends);
};
const servePlan = (patch: Partial<SeoPlan> = {}) => {
  state.plan = () => reply(plan(patch));
};

beforeEach(() => {
  vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
  nav.push('/seo');
  state = {
    trends: () => reply(full()),
    load: () => reply({ id: 'l1' }, 201),
    weekly: () => reply({ weekly: true }),
    plan: () => reply(plan()),
    done: () => reply({ key: 'k' }, 201),
  };
  api.createEnabled = true;
  api.compose.mockReset();
  api.request.mockReset();
  api.request.mockImplementation((path: string, options: RequestInit = {}) => {
    if (path === '/seo/overview') {
      return state.trends();
    }
    if (path === '/seo/overview/site') {
      return options.method === 'PUT' ? state.weekly() : state.load();
    }
    if (path === '/seo/overview/site/history') {
      return state.load();
    }
    if (path === '/seo/plan') {
      return state.plan();
    }
    if (path.startsWith('/seo/plan/done')) {
      return state.done();
    }
    if (path === '/seo/checks') {
      return reply({
        credits: { left: 300, limit: 300, monthly: true },
        cost: { answer: 1 },
        engines: [],
        checks: [],
        tracker: null,
      });
    }
    return reply({}, 404);
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const show = () =>
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <Seo />
    </SWRConfig>
  );

const region = (name: string) => screen.findByRole('region', { name });
// the cards with their charts and lists are one press away
const openDetail = async () => {
  const toggle = await screen.findByRole('button', { name: /the keywords/ });
  if (toggle.getAttribute('aria-expanded') === 'false') {
    fireEvent.click(toggle);
  }
};
// what one of the numbers says, with everything behind the fold still closed
const tile = async (name: string) => {
  const numbers = within(await region('Your numbers'));
  return within(numbers.getByText(name).closest('li') as HTMLElement);
};
const card = async (name: string) => {
  await openDetail();
  return region(name);
};
const open = async () =>
  (await screen.findAllByRole('button', { pressed: true })).map(
    (p) => p.textContent
  );
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

describe('where /seo lands', () => {
  it('opens the overview once there is something to show', async () => {
    show();

    expect(await card('AI search score')).toBeTruthy();
    expect(await open()).toEqual(['Overview']);
  });

  it('keeps a new workspace on AI search', async () => {
    serve(nothing());
    show();

    expect(
      await screen.findByText('300 of 300 credits left this month')
    ).toBeTruthy();
    expect(await open()).toEqual(['AI search']);
    expect(
      screen.queryByRole('region', { name: 'AI search score' })
    ).toBeNull();
  });

  it('falls back to AI search when the overview cannot be read', async () => {
    state.trends = () => reply({}, 500);
    show();

    expect(
      await screen.findByText('300 of 300 credits left this month')
    ).toBeTruthy();
    expect(await open()).toEqual(['AI search']);
  });

  it('opens the tab an address names, AI search too', async () => {
    nav.push('/seo?tab=ai');
    show();

    expect(
      await screen.findByText('300 of 300 credits left this month')
    ).toBeTruthy();
    expect(await open()).toEqual(['AI search']);

    await press('Overview');
    expect(await card('Google rank')).toBeTruthy();

    await press('AI search');
    expect(await open()).toEqual(['AI search']);
  });

  it('does not move a customer whose first numbers come in', async () => {
    serve(nothing());
    show();
    await screen.findByText('300 of 300 credits left this month');

    serve(full());
    await act(async () => {
      nav.push('/seo');
    });
    await press('Overview');
    await card('AI search score');
    await act(async () => {
      nav.push('/seo');
    });

    expect(await open()).toEqual(['AI search']);
  });
});

describe('the cards', () => {
  it('says each number, how it moved and where to see more', async () => {
    show();

    const ai = within(await card('AI search score'));
    expect(ai.getByText('42%')).toBeTruthy();
    expect(ai.getByText('Up 5 points since last week')).toBeTruthy();
    expect(
      ai.getByText(`Up 12 points since ${day('2026-12-08T06:00:00.000Z')}`)
    ).toBeTruthy();
    expect(
      ai.getByRole('link', { name: 'Open AI search' }).getAttribute('href')
    ).toBe('/seo?tab=ai');

    const ranks = within(await card('Google rank'));
    expect(ranks.getByText('3')).toBeTruthy();
    expect(ranks.getByText('of 4 keywords in the top 10')).toBeTruthy();
    expect(ranks.getByText('Average position 8.3')).toBeTruthy();
    expect(
      ranks.getByText('1 more keyword in the top 10 than last week')
    ).toBeTruthy();
    expect(
      ranks.getByRole('link', { name: 'Open Google rank' }).getAttribute('href')
    ).toBe('/seo?tab=ranks');

    const site = within(await card('Your website on Google'));
    expect(site.getByText('1,234')).toBeTruthy();
    expect(site.getByText('230')).toBeTruthy();
    expect(
      site.getByText('12 more searches in December than in November')
    ).toBeTruthy();
    expect(
      site.getByText('20 fewer estimated visits in December than in November')
    ).toBeTruthy();
    expect(
      site.getByText('334 more searches in December than in October')
    ).toBeTruthy();
    expect(
      site.getByText(
        'Estimated visits from Google a month. An estimate from search positions, not your real traffic.'
      )
    ).toBeTruthy();
    expect(
      site.getByText('Top 3: 4 · 4 to 10: 11 · 11 to 20: 20 · 21 to 100: 1,199')
    ).toBeTruthy();

    const audit = within(await card('Site check score'));
    expect(audit.getByText('76')).toBeTruthy();
    expect(audit.getByText('out of 100')).toBeTruthy();
    expect(
      audit.getByText(`Down 4 points since ${day('2026-11-03T06:00:00.000Z')}`)
    ).toBeTruthy();
    expect(
      audit.getByRole('link', { name: 'Open Site check' }).getAttribute('href')
    ).toBe('/seo?tab=site');
  });

  it('gives every chart its numbers in words', async () => {
    const TZ = process.env.TZ;
    // a month is named for itself, wherever the customer is
    process.env.TZ = 'America/Los_Angeles';
    show();
    await card('AI search score');

    const charts = screen
      .getAllByRole('img')
      .map((p) => p.getAttribute('aria-label'));
    process.env.TZ = TZ;

    expect(charts).toHaveLength(5);
    expect(charts[0]).toMatch(
      /^AI search score, oldest first: .*: 30%,.*: 42%$/
    );
    expect(charts[1]).toMatch(
      /^Keywords in the top 10, oldest first: .*: 2,.*: 3$/
    );
    expect(charts[2]).toBe(
      'Searches you show up for, oldest first: Oct 2026: 900, Nov 2026: 1,222, Dec 2026: 1,234'
    );
    expect(charts[3]).toBe(
      'Estimated visits a month, oldest first: Oct 2026: 100, Nov 2026: 250, Dec 2026: 230'
    );
    expect(charts[4]).toMatch(
      /^Site check score, oldest first: .*: 80,.*: 76$/
    );
  });

  it('names the earlier date when a week or a month was missed', async () => {
    serve(
      full({
        ai: {
          brand: 'Acme',
          points: [
            { date: '2026-11-03T06:00:00.000Z', score: 42 },
            { date: '2026-12-22T06:00:00.000Z', score: 42 },
          ],
          change: {
            previous: { by: 0, since: '2026-11-03T06:00:00.000Z' },
            first: { by: 0, since: '2026-11-03T06:00:00.000Z' },
          },
          paused: null,
        },
        website: website({
          points: [month('2026-09', 100, 5), month('2026-12', 90, 5)],
          change: {
            keywords: {
              previous: { by: -10, since: '2026-09-01T00:00:00.000Z' },
              first: { by: -10, since: '2026-09-01T00:00:00.000Z' },
            },
            visits: {
              previous: { by: 0, since: '2026-09-01T00:00:00.000Z' },
              first: { by: 0, since: '2026-09-01T00:00:00.000Z' },
            },
          },
        }),
      })
    );
    show();

    const ai = within(await card('AI search score'));
    expect(
      ai.getByText(`Same as on ${day('2026-11-03T06:00:00.000Z')}`)
    ).toBeTruthy();
    const site = within(await card('Your website on Google'));
    expect(
      site.getByText('10 fewer searches in December than in September')
    ).toBeTruthy();
    expect(
      site.getByText('Same estimated visits in December as in September')
    ).toBeTruthy();
  });

  it('adds the year to a month from a year ago', async () => {
    serve(
      full({
        website: website({
          points: [month('2025-12', 100, 5), month('2026-12', 148, 5)],
          change: {
            keywords: {
              previous: { by: 48, since: '2025-12-01T00:00:00.000Z' },
              first: { by: 48, since: '2025-12-01T00:00:00.000Z' },
            },
            visits: NONE,
          },
        }),
      })
    );
    show();
    const site = within(await card('Your website on Google'));
    const then = new Date('2025-12-01').toLocaleDateString(undefined, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });

    expect(
      site.getByText(`48 more searches in December than in ${then}`)
    ).toBeTruthy();
  });

  // a check that stopped coming must not read as this week's news
  it('names the day it compares with once the latest check is old', async () => {
    vi.setSystemTime(new Date('2027-02-20T12:00:00Z'));
    show();
    const since = day('2026-12-15T06:00:00.000Z');

    const ai = within(await card('AI search score'));
    expect(ai.getByText(`Up 5 points since ${since}`)).toBeTruthy();
    const ranks = within(await card('Google rank'));
    expect(
      ranks.getByText(`1 more keyword in the top 10 than on ${since}`)
    ).toBeTruthy();
    const site = within(await card('Your website on Google'));
    expect(
      site.getByText('12 more searches in December than in November')
    ).toBeTruthy();
  });

  it.each([
    ['AI search score', { left: 1, limit: 30, monthly: false }, 'Upgrade'],
    ['Google rank', { left: 1, limit: 300, monthly: true }, ''],
  ])('says %s is paused when out of credits', async (name, credits, offer) => {
    const paused = { weeklyCredits: 4 };
    serve(
      full({
        credits: { ...credits, canBuy: true },
        ai: { ...full().ai, paused },
        ranks: { ...full().ranks, paused },
      })
    );
    show();
    const block = within(await card(name));

    expect(block.getByText('Paused: out of credits')).toBeTruthy();
    expect(
      block.getByText('It starts again when you have 4 credits.')
    ).toBeTruthy();
    expect(
      block.getByRole('button', { name: 'Get more credits' })
    ).toBeTruthy();
    expect(
      block.queryAllByRole('button', { name: 'Upgrade to Post0 Pro' })
    ).toHaveLength(offer ? 1 : 0);
  });

  // the way to more credits is on the card, which the fold keeps out of sight
  it.each(['AI search score', 'Google rank'])(
    'opens the %s card from its paused tile',
    async (name) => {
      const paused = { weeklyCredits: 4 };
      serve(
        full({
          credits: { left: 1, limit: 30, monthly: false, canBuy: true },
          ai: { ...full().ai, paused },
          ranks: { ...full().ranks, paused },
        })
      );
      show();
      await tile(name);

      await press(`How to restart: ${name}`);

      const block = await region(name);
      expect(document.activeElement).toBe(block);
      expect(
        within(block).getByRole('button', { name: 'Upgrade to Post0 Pro' })
      ).toBeTruthy();
    }
  );

  it('does not promise a next check to a paused one that has none yet', async () => {
    serve(
      nothing({
        ai: {
          brand: 'Acme',
          points: [],
          change: NONE,
          paused: { weeklyCredits: 4 },
        },
      })
    );
    nav.push('/seo?tab=overview');
    show();
    const ai = within(await card('AI search score'));

    expect(ai.getByText('Paused: out of credits')).toBeTruthy();
    expect(ai.queryByText(/next weekly check/)).toBeNull();
  });

  it('says what an empty card needs, with one way to start', async () => {
    serve(nothing());
    nav.push('/seo?tab=overview');
    show();

    const ai = within(await card('AI search score'));
    expect(
      ai.getByText(
        'Check what AI says about your brand, then turn on the weekly check to see your score over time.'
      )
    ).toBeTruthy();
    expect(
      ai
        .getByRole('link', { name: 'Start with AI search' })
        .getAttribute('href')
    ).toBe('/seo?tab=ai');

    const ranks = within(await card('Google rank'));
    expect(
      ranks.getByText(
        'Track your keywords on Google to see their positions over time.'
      )
    ).toBeTruthy();
    expect(ranks.getByRole('link', { name: 'Open Google rank' })).toBeTruthy();

    const audit = within(await card('Site check score'));
    expect(
      audit.getByText('Check every page of your website to see what to fix.')
    ).toBeTruthy();
    expect(audit.getByRole('link', { name: 'Open Site check' })).toBeTruthy();
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });

  // the plan quotes a check run by hand, so "not checked" would be false
  it('says there is no weekly check yet when the plan quotes one by hand', async () => {
    serve(nothing());
    servePlan({ detail });
    nav.push('/seo?tab=overview');
    show();

    const number = await tile('AI search score');
    expect(await number.findByText('No weekly check yet')).toBeTruthy();
    expect(number.queryByText('Not checked yet')).toBeNull();

    const ai = within(await card('AI search score'));
    expect(ai.getByText('No weekly check yet')).toBeTruthy();
    expect(ai.queryByText(/then turn on the weekly check/)).toBeNull();
  });

  it('says a started check has no numbers yet', async () => {
    serve(
      nothing({
        ai: { brand: 'Acme', points: [], change: NONE, paused: null },
        ranks: {
          domain: 'acme.com',
          points: [],
          change: NONE,
          paused: null,
        },
      })
    );
    nav.push('/seo?tab=overview');
    show();

    const ai = within(await card('AI search score'));
    expect(
      ai.getByText('Your first score shows here after the next weekly check.')
    ).toBeTruthy();
    const ranks = within(await card('Google rank'));
    expect(
      ranks.getByText(
        'Your first positions show here after the next weekly check.'
      )
    ).toBeTruthy();
  });

  it('says which keywords a rank sentence is about', async () => {
    const ranks = full().ranks;
    serve(
      full({
        ranks: {
          ...ranks,
          points: [
            ranks.points[0],
            { ...ranks.points[1], top10: 1, found: 1, averagePosition: 2 },
          ],
          change: {
            previous: {
              by: 0,
              since: '2026-12-15T07:00:00.000Z',
              partial: true,
            },
            first: null,
          },
        },
      })
    );
    show();
    const block = within(await card('Google rank'));

    expect(
      block.getByText(
        'Same number in the top 10 as last week, of the keywords checked both times'
      )
    ).toBeTruthy();
    expect(
      block.getByText('Average position 2, for 1 of 4 keywords found')
    ).toBeTruthy();
  });

  it('says when a tracked website was not found', async () => {
    serve(
      full({
        ranks: {
          domain: 'acme.com',
          points: [
            {
              date: '2026-12-22T07:00:00.000Z',
              top10: 0,
              checked: 2,
              found: 0,
              averagePosition: null,
            },
          ],
          change: NONE,
          paused: null,
        },
      })
    );
    show();

    const ranks = within(await card('Google rank'));
    expect(ranks.getByText('Not found in the top 30 yet')).toBeTruthy();
    expect(ranks.getByText('First check')).toBeTruthy();
  });
});

describe('the website numbers', () => {
  it('shows the price of the first load before it is pressed', async () => {
    serve(
      nothing({
        website: {
          ...nothing().website,
          suggested: { domain: 'acme.com', market: 'de' },
        },
      })
    );
    nav.push('/seo?tab=overview');
    show();
    await card('Your website on Google');

    expect((screen.getByLabelText('Website') as HTMLInputElement).value).toBe(
      'acme.com'
    );
    expect(sent('POST')).toEqual([]);
    const before = reads();
    await press('Load my numbers for 4 credits');

    expect(sent('POST')).toEqual([{ domain: 'acme.com', market: 'de' }]);
    expect(reads()).toBeGreaterThan(before);
  });

  it('asks for a website it can read', async () => {
    serve(nothing());
    nav.push('/seo?tab=overview');
    show();
    await card('Your website on Google');

    type('Website', 'not a website');
    await press('Load my numbers for 4 credits');

    expect(screen.getByText('Write a website like example.com.')).toBeTruthy();
    expect(sent('POST')).toEqual([]);
  });

  it('says why a load failed', async () => {
    serve(nothing());
    state.load = () =>
      reply(
        {
          message:
            'We found no Google search numbers for this website yet. You were not charged.',
        },
        422
      );
    nav.push('/seo?tab=overview');
    show();
    await card('Your website on Google');

    type('Website', 'acme.com');
    await press('Load my numbers for 4 credits');

    expect(
      screen.getByText(
        'We found no Google search numbers for this website yet. You were not charged.'
      )
    ).toBeTruthy();
  });

  // nothing else on the card says why the list is missing, and the invite to
  // update would have them pay again
  it('says when the searches could not be read, and what it cost', async () => {
    serve(nothing());
    state.load = () => {
      serve(full());
      return reply({ id: 'l1', unread: { credits: 2, price: 4 } }, 201);
    };
    nav.push('/seo?tab=overview');
    show();
    await card('Your website on Google');

    type('Website', 'acme.com');
    await press('Load my numbers for 4 credits');

    expect(await screen.findByText(UNREAD)).toBeTruthy();
    expect(
      screen.queryByText(
        'Update your numbers to see the searches nearest page 1.'
      )
    ).toBeNull();
  });

  it('keeps the older list beside that line until a list is read', async () => {
    servePlan({ detail });
    state.load = () =>
      reply({ id: 'l1', unread: { credits: 2, price: 4 } }, 201);
    show();
    await card('Your website on Google');

    await press('Update now for 4 credits');

    expect(screen.getByText(UNREAD)).toBeTruthy();
    expect(screen.getByText('search at 24')).toBeTruthy();

    state.load = () => reply({ id: 'l2' }, 201);
    await press('Update now for 4 credits');

    expect(screen.queryByText(UNREAD)).toBeNull();
  });

  it('shows on each button what the server says it costs', async () => {
    show();
    await card('Your website on Google');

    await press('Update now for 4 credits');
    expect(sent('POST')).toEqual([{ domain: 'acme.com', market: 'gb' }]);

    await press('Show the past 12 months for 17 credits');
    expect(sentHistory()).toEqual([{ domain: 'acme.com', market: 'gb' }]);

    await press('Change website');
    type('Website', 'other.com');
    expect(screen.queryByRole('button', { name: /past 12 months/ })).toBeNull();
    await press('Load my numbers for 4 credits');

    expect(sent('POST')[1]).toEqual({ domain: 'other.com', market: 'gb' });
  });

  it('offers no history once the past 12 months are there', async () => {
    serve(full({ website: website({ prices: { load: 4, history: null } }) }));
    show();
    const site = within(await card('Your website on Google'));

    expect(
      site.getByRole('button', { name: 'Update now for 4 credits' })
    ).toBeTruthy();
    expect(site.queryByRole('button', { name: /past 12 months/ })).toBeNull();
  });

  it('says why the history could not be loaded', async () => {
    state.load = () =>
      reply(
        {
          message: 'You already have the past 12 months. Nothing was charged.',
        },
        400
      );
    show();
    await card('Your website on Google');

    await press('Show the past 12 months for 17 credits');

    expect(
      screen.getByText(
        'You already have the past 12 months. Nothing was charged.'
      )
    ).toBeTruthy();
  });

  it('offers more credits when they do not cover a load', async () => {
    serve(
      full({
        credits: { left: 1, limit: 300, monthly: true, canBuy: true },
      })
    );
    show();
    const site = within(await card('Your website on Google'));
    const disabled = (name: string) =>
      (site.getByRole('button', { name }) as HTMLButtonElement).disabled;

    expect(disabled('Update now for 4 credits')).toBe(true);
    expect(disabled('Show the past 12 months for 17 credits')).toBe(true);
    expect(site.getByText('This needs 4 credits and you have 1.')).toBeTruthy();
    expect(
      site.getAllByRole('button', { name: 'Get more credits' })
    ).toHaveLength(1);
  });

  it('offers a plan to a workspace out of free credits', async () => {
    serve(full({ credits: { left: 5, limit: 30, monthly: false } }));
    show();
    const site = within(await card('Your website on Google'));

    expect(
      site.getByText('This needs 17 credits and you have 5.')
    ).toBeTruthy();
    expect(
      site.getByRole('button', { name: 'Upgrade to Post0 Pro' })
    ).toBeTruthy();
    expect(site.queryByRole('button', { name: 'Get more credits' })).toBeNull();
  });

  it('hides the positions it was not told', async () => {
    const [first, second, latest] = website().points;
    serve(
      full({
        website: website({
          points: [
            first,
            second,
            { ...latest, top3: null as never, from21To100: null as never },
          ],
        }),
      })
    );
    show();
    const site = within(await card('Your website on Google'));

    expect(site.getByText('1,234')).toBeTruthy();
    expect(site.queryByText(/Top 3/)).toBeNull();
  });

  it('turns the weekly update on and off', async () => {
    show();
    const site = within(await card('Your website on Google'));
    const toggle = () =>
      site.getByRole('switch', { name: 'Update every week' });

    expect(toggle().getAttribute('aria-checked')).toBe('false');
    expect(site.getByText('Uses 4 credits a week')).toBeTruthy();

    serve(
      full({
        website: website({
          weekly: {
            on: true,
            available: true,
            nextRunAt: '2026-12-29T09:00:00.000Z',
            skipped: null,
            skippedAt: null,
          },
        }),
      })
    );
    await act(async () => {
      fireEvent.click(toggle());
    });

    expect(sent('PUT')).toEqual([{ weekly: true }]);
    expect(toggle().getAttribute('aria-checked')).toBe('true');
    expect(
      site.getByText(`Next update: ${day('2026-12-29T09:00:00.000Z')}`)
    ).toBeTruthy();
  });

  it('needs a weekly check before it can be turned on', async () => {
    serve(
      full({
        website: website({
          weekly: {
            on: false,
            available: false,
            nextRunAt: null,
            skipped: null,
            skippedAt: null,
          },
        }),
      })
    );
    show();
    const site = within(await card('Your website on Google'));

    expect(
      (
        site.getByRole('switch', {
          name: 'Update every week',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(
      site.getByText(
        'It runs with a weekly AI check or rank tracking. Turn one on first.'
      )
    ).toBeTruthy();
  });

  it('can still be turned off when no weekly check runs', async () => {
    serve(
      full({
        website: website({
          weekly: {
            on: true,
            available: false,
            nextRunAt: '2026-12-29T09:00:00.000Z',
            skipped: null,
            skippedAt: null,
          },
        }),
      })
    );
    show();
    expect(
      (await tile('Searches on Google')).getByText(
        'On hold: your weekly AI check and rank tracking are both off or paused.'
      )
    ).toBeTruthy();
    const site = within(await card('Your website on Google'));

    expect(
      site.getByText(
        'On hold: your weekly AI check and rank tracking are both off or paused.'
      )
    ).toBeTruthy();
    expect(site.queryByText(/Next update/)).toBeNull();
    await act(async () => {
      fireEvent.click(site.getByRole('switch', { name: 'Update every week' }));
    });
    expect(sent('PUT')).toEqual([{ weekly: false }]);
  });

  it('says a week was skipped for credits', async () => {
    serve(
      full({
        website: website({
          weekly: {
            on: true,
            available: true,
            nextRunAt: '2026-12-29T09:00:00.000Z',
            skipped: 'credits',
            skippedAt: '2026-12-22T09:00:00.000Z',
          },
        }),
      })
    );
    show();
    const skipped =
      'The last weekly update did not run: not enough credits. We try again in a week.';
    expect((await tile('Searches on Google')).getByText(skipped)).toBeTruthy();
    const site = within(await card('Your website on Google'));

    expect(site.getByText(skipped)).toBeTruthy();
  });

  it.each([
    ['failed', 'failed'],
    ['no_numbers', 'found no numbers for this website'],
  ])('says when the last weekly update %s', async (skipped, words) => {
    serve(
      full({
        website: website({
          weekly: {
            on: true,
            available: true,
            nextRunAt: '2026-12-29T09:00:00.000Z',
            skipped,
            skippedAt: '2026-12-22T09:00:00.000Z',
          },
        }),
      })
    );
    show();
    const missed = `Last update on ${day(
      '2026-12-22T09:00:00.000Z'
    )} ${words}. We try again on ${day('2026-12-29T09:00:00.000Z')}.`;
    expect((await tile('Searches on Google')).getByText(missed)).toBeTruthy();
    const site = within(await card('Your website on Google'));

    expect(site.getByText(missed)).toBeTruthy();
    expect(site.queryByText(/Next update/)).toBeNull();
  });

  it('keeps the numbers when the provider is not set up', async () => {
    serve(full({ website: website({ enabled: false }) }));
    show();
    const site = within(await card('Your website on Google'));

    expect(site.getByText('1,234')).toBeTruthy();
    expect(
      site.getByText('Website numbers cannot be updated right now.')
    ).toBeTruthy();
    expect(site.queryByRole('button', { name: /Update now/ })).toBeNull();
  });
});

const link = (name: string) =>
  screen.getByRole('link', { name }).getAttribute('href')!;
const ideaOf = (name: string) =>
  new URL(link(name), 'http://x').searchParams.get('idea');

describe('the plan', () => {
  it('puts three actions first, each with its evidence', async () => {
    show();
    const block = await region("This week's plan");
    const inside = within(block);

    expect(
      inside.getByText(
        '3 things, biggest effect first. Each one starts in Post0.'
      )
    ).toBeTruthy();
    expect(
      inside.getByText('AI named Buffer in 5 of 6 answers and Acme in 0.')
    ).toBeTruthy();
    expect(
      inside.getByText(
        `Google, United Kingdom (English): 1,300 searches a month, and acme.com was at position 24 when listed ${day(
          '2026-12-22T09:00:00.000Z'
        )}.`
      )
    ).toBeTruthy();
    expect(inside.getByText('Title is too long')).toBeTruthy();
    expect(
      inside.getByText(
        `Found on 8 pages of acme.com in your site check of ${day(
          '2026-12-20T06:00:00.000Z'
        )}. Keep it to about 60 characters so search results can show all of it.`
      )
    ).toBeTruthy();

    const text = block.textContent!;
    expect(text.indexOf(COMPARE)).toBeLessThan(text.indexOf(PAGE_TWO));
    expect(text.indexOf(PAGE_TWO)).toBeLessThan(
      text.indexOf('Title is too long')
    );
    // no page writer exists, and no effect is invented
    expect(text).not.toMatch(/draft|\+\d+ visits/i);
  });

  it('starts each action on something Post0 has', async () => {
    show();
    await region("This week's plan");

    expect(link(`Make a video: ${COMPARE}`)).toMatch(
      /^\/create\?format=tips&idea=.+&write=1$/
    );
    expect(ideaOf(`Make a video: ${COMPARE}`)).toContain(
      'Compare Acme and Buffer'
    );
    expect(ideaOf(`Make a video: ${PAGE_TWO}`)).toContain(
      '"schedule reels free"'
    );
    expect(ideaOf(`Make a video: ${PAGE_TWO}`)).toContain('acme.com');
    expect(link('Show the 8 pages: Title is too long')).toBe('/seo?tab=site');
  });

  it('sends what is not set up to where it is set up', async () => {
    servePlan({
      next: [
        { kind: 'start_ai', checkId: 'c1', key: 'start_ai', source: 'ai' },
        { kind: 'start_ranks', key: 'start_ranks', source: 'google' },
        { kind: 'start_audit', key: 'start_audit', source: 'site' },
      ],
      more: [
        {
          kind: 'easier',
          market: 'gb',
          keyword: 'scheduler',
          domain: 'acme.com',
          volume: 12100,
          checkedAt: '2026-12-22T07:00:00.000Z',
          key: 'easier:acme.com:scheduler',
          source: 'google',
        },
        {
          kind: 'rank_low',
          market: 'us',
          keyword: 'post planner',
          domain: 'acme.com',
          position: 14,
          checkedAt: '2026-12-22T07:00:00.000Z',
          key: 'rank_low:acme.com:us:post planner',
          source: 'google',
        },
        {
          kind: 'rank_fell',
          market: 'us',
          keyword: 'reels app',
          domain: 'acme.com',
          previous: 3,
          position: 12,
          checkedAt: '2026-12-22T07:00:00.000Z',
          key: 'rank_fell:acme.com:us:reels app',
          source: 'google',
        },
      ],
    });
    show();
    await region("This week's plan");

    expect(link('Start the weekly check: Start the weekly AI check')).toBe(
      '/seo?result=c1'
    );
    expect(link('Set up rank tracking: Track your Google rank')).toBe(
      '/seo?tab=ranks'
    );
    expect(link('Check my site: Check your website')).toBe('/seo?tab=site');
    expect(
      link('Find easier searches: Track easier searches than "scheduler"')
    ).toBe('/seo?tab=keywords');
    const checked = day('2026-12-22T07:00:00.000Z');
    [
      `Google, United Kingdom (English): "scheduler" gets 12,100 searches a month and acme.com was not in the top 30 when checked ${checked}. Smaller searches are usually easier to rank for.`,
      `Google, United States (English): acme.com was at position 14 when checked ${checked}. Page 1 ends at position 10.`,
      `Google, United States (English): acme.com moved from position 3 to 12, as checked ${checked}.`,
    ].forEach((text) => expect(screen.getByText(text)).toBeTruthy());
  });

  it('asks for a first AI check where there is none', async () => {
    servePlan({
      next: [
        { kind: 'start_ai', checkId: null, key: 'start_ai', source: 'ai' },
      ],
      more: [],
    });
    show();
    await region("This week's plan");

    expect(link('Check AI search: Check what AI says about your brand')).toBe(
      '/seo?tab=ai'
    );
    expect(screen.getByText('1 thing. It starts in Post0.')).toBeTruthy();
    expect(screen.queryByText(/more idea/)).toBeNull();
  });

  it('folds the other ideas away', async () => {
    show();
    const block = within(await region("This week's plan"));
    const fold = block.getByText('2 more ideas').closest('details')!;

    expect(fold.open).toBe(false);
    expect(
      within(fold).getByText('Answer "schedule posts from ChatGPT"')
    ).toBeTruthy();
    expect(
      within(fold).getByText(
        'For this question, AI named Buffer, Later and not Acme.'
      )
    ).toBeTruthy();
    expect(
      within(fold).getByText(
        `Google, United Kingdom (English): acme.com was at position 8 and was not in the top 30 when checked ${day(
          '2026-12-22T07:00:00.000Z'
        )}.`
      )
    ).toBeTruthy();
  });

  it('writes a post where videos are off', async () => {
    api.createEnabled = false;
    show();
    await region("This week's plan");

    await press('Write a post: Write a post that compares Acme and Buffer');
    expect(api.compose).toHaveBeenLastCalledWith([
      { content: 'Acme or Buffer?' },
    ]);
    await press(`Write a post: ${PAGE_TWO}`);
    expect(api.compose).toHaveBeenLastCalledWith([
      { content: 'schedule reels free' },
    ]);
  });

  it('marks an action done and reads the plan again', async () => {
    show();
    await region("This week's plan");
    const before = planReads();

    await press(`Done: ${COMPARE}`);

    expect(sent('POST', '/seo/plan/done')).toEqual([{ key: 'compare:buffer' }]);
    expect(planReads()).toBeGreaterThan(before);
  });

  it('says why an action could not be marked done', async () => {
    state.done = () =>
      reply({ message: 'This is no longer in your plan.' }, 404);
    show();
    await region("This week's plan");

    await press(`Done: ${COMPARE}`);

    expect(screen.getByText('This is no longer in your plan.')).toBeTruthy();
    expect(screen.queryByText(`Marked done: ${COMPARE}`)).toBeNull();
  });

  // the button that was pressed leaves with its row
  it('moves focus to the plan after Done and says what was marked', async () => {
    show();
    const before = within(await region("This week's plan"));
    servePlan({ next: [ITEMS.pageTwo, ITEMS.fixSite] });

    await press(`Done: ${COMPARE}`);

    expect(
      before.queryByRole('button', { name: `Done: ${COMPARE}` })
    ).toBeNull();
    expect(document.activeElement).toBe(
      before.getByRole('heading', { level: 2, name: "This week's plan" })
    );
    expect(before.getByRole('status').textContent).toBe(
      `Marked done: ${COMPARE}`
    );
  });

  it('keeps the results heading, with focus and a line, after the last Undo', async () => {
    const at = '2026-12-20T09:00:00.000Z';
    servePlan({
      done: [
        {
          id: 'd1',
          item: ITEMS.compare,
          metric: null,
          doneAt: at,
          before: null,
          now: null,
          unmeasured: null,
        },
      ],
    });
    show();
    await region(RESULTS);
    servePlan({ done: [] });

    await press(`Undo: ${COMPARE}`);

    const block = within(await region(RESULTS));
    expect(document.activeElement).toBe(
      block.getByRole('heading', { level: 2, name: RESULTS })
    );
    expect(block.getByRole('status').textContent).toBe(`Undone: ${COMPARE}`);
    expect(block.queryByRole('list')).toBeNull();
  });

  it('shows how the done work went, and takes one back', async () => {
    const at = '2026-12-20T09:00:00.000Z';
    const later = '2026-12-27T09:00:00.000Z';
    servePlan({
      done: [
        {
          id: 'd1',
          item: ITEMS.compare,
          metric: 'ai_score',
          doneAt: at,
          before: { value: 30, date: at },
          now: { value: 42, date: later },
          unmeasured: null,
        },
        {
          id: 'd2',
          item: ITEMS.pageTwo,
          metric: 'position',
          doneAt: at,
          before: { value: null, date: at },
          now: { value: 8, date: later },
          unmeasured: null,
        },
        {
          id: 'd3',
          item: ITEMS.fixSite,
          metric: 'pages',
          doneAt: at,
          before: { value: 8, date: at },
          now: null,
          unmeasured: null,
        },
      ],
    });
    show();
    const block = within(await region(RESULTS));

    expect(block.getByText('Was 30%, now 42%')).toBeTruthy();
    expect(block.getByText('Was not in top 30, now 8')).toBeTruthy();
    expect(block.getByText('Too early')).toBeTruthy();
    expect(
      block.getByText(`Pages with this problem · Marked done ${day(at)}`)
    ).toBeTruthy();
    expect(
      block.getByText(`AI score on the same questions · Marked done ${day(at)}`)
    ).toBeTruthy();

    const before = planReads();
    await press(`Undo: ${COMPARE}`);

    expect(undone()).toEqual(['/seo/plan/done/d1']);
    expect(planReads()).toBeGreaterThan(before);
  });

  it('says why work has no newer number, and not that it is too early', async () => {
    const at = '2026-12-20T09:00:00.000Z';
    servePlan({
      done: (['unlisted', 'untracked', 'unchecked', 'changed'] as const).map(
        (unmeasured) => ({
          id: unmeasured,
          item: ITEMS.pageTwo,
          metric: 'position' as const,
          doneAt: at,
          before: { value: 14, date: at },
          now: null,
          unmeasured,
        })
      ),
    });
    show();
    const block = within(await region(RESULTS));

    expect(block.getByText('Not in the latest list of searches')).toBeTruthy();
    expect(block.getByText('Not tracked now')).toBeTruthy();
    expect(block.getByText('Not in your latest rank check')).toBeTruthy();
    expect(
      block.getByText('Cannot compare: your AI check changed')
    ).toBeTruthy();
    expect(block.queryByText('Too early')).toBeNull();
    expect(block.queryByText(/top 30/)).toBeNull();
  });

  it('says nothing about done work before there is any', async () => {
    show();
    await region("This week's plan");

    expect(screen.queryByRole('region', { name: RESULTS })).toBeNull();
  });

  it('says when the list is done', async () => {
    servePlan({ next: [], more: [] });
    show();

    expect(
      await screen.findByText(
        'You are through this list. New ideas show here as your numbers change.'
      )
    ).toBeTruthy();
  });

  it('keeps the numbers when the plan cannot be read', async () => {
    state.plan = () => reply({}, 500);
    show();

    expect(await screen.findByText('Could not load your plan.')).toBeTruthy();
    expect(await region('Your numbers')).toBeTruthy();
  });
});

describe('your numbers', () => {
  it('says each of the four in a line', async () => {
    show();
    const block = within(await region('Your numbers'));

    [
      '42%',
      'Up 5 points since last week',
      '3',
      'of 4 keywords in the top 10',
      '1 more keyword in the top 10 than last week',
      '1,234',
      'About 230 visits a month (estimate)',
      '12 more searches in December than in November',
      '76',
      `Down 4 points since ${day('2026-11-03T06:00:00.000Z')}`,
    ].forEach((text) => expect(block.getByText(text)).toBeTruthy());
    expect(block.queryAllByRole('img')).toHaveLength(0);
  });

  it('says what is missing and what is paused', async () => {
    serve(
      nothing({
        ai: {
          brand: 'Acme',
          points: [],
          change: NONE,
          paused: { weeklyCredits: 4 },
        },
      })
    );
    nav.push('/seo?tab=overview');
    show();
    const block = within(await region('Your numbers'));

    expect(block.getByText('Paused: out of credits')).toBeTruthy();
    expect(block.queryByText(/next weekly check/)).toBeNull();
    expect(block.getByText('No keywords tracked yet')).toBeTruthy();
    expect(block.getByText('Not loaded yet')).toBeTruthy();
    expect(block.getByText('Not checked yet')).toBeTruthy();
  });
});

describe('the words behind the numbers', () => {
  it('are one press away', async () => {
    show();
    await region('Your numbers');
    const toggle = screen.getByRole('button', {
      name: 'See the keywords and update settings',
    });
    const website_ = () =>
      screen.queryByRole('region', { name: 'Your website on Google' });

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(website_()).toBeNull();

    await press('See the keywords and update settings');
    expect(website_()).toBeTruthy();

    await press('Hide the keywords and update settings');
    expect(website_()).toBeNull();
  });

  it('lists questions, keywords, close searches and problems', async () => {
    servePlan({ detail });
    show();

    const ai = within(await card('AI search score'));
    expect(ai.getByText('best social scheduler')).toBeTruthy();
    expect(ai.getByText('AI named Buffer, Later instead')).toBeTruthy();
    expect(
      ai.getByText('Named you in 1 of 3 answers · Also named Publer')
    ).toBeTruthy();
    expect(ai.getByText('Did not name you')).toBeTruthy();

    const ranks = within(await card('Google rank'));
    expect(ranks.getByText('#1')).toBeTruthy();
    expect(ranks.getByText('Not in top 30')).toBeTruthy();
    expect(ranks.getByText('Could not check')).toBeTruthy();

    const site = within(await card('Your website on Google'));
    expect(site.getByText('Closest to page 1')).toBeTruthy();
    expect(site.getByText('search at 24')).toBeTruthy();
    expect(site.getByText('480 searches a month')).toBeTruthy();
    expect(site.getByText('Position 24')).toBeTruthy();
    const rest = site.getByText('2 more searches').closest('details')!;
    expect(rest.open).toBe(false);
    expect(within(rest).getByText('search at 88')).toBeTruthy();
    expect(within(rest).queryByText('search at 24')).toBeNull();

    const audit = within(await card('Site check score'));
    expect(audit.getByText('Title is too long')).toBeTruthy();
    expect(audit.getByText('8 pages')).toBeTruthy();
    expect(audit.getByText('No sitemap found')).toBeTruthy();
    expect(audit.getByText('Whole website')).toBeTruthy();
  });

  it('says how to get the close searches, or that there are none', async () => {
    show();
    const site = within(await card('Your website on Google'));
    expect(
      site.getByText('Update your numbers to see the searches nearest page 1.')
    ).toBeTruthy();

    cleanup();
    servePlan({
      detail: {
        ...detail,
        searches: { listedAt: '2026-12-22T09:00:00.000Z', rows: [] },
      },
    });
    show();
    const again = within(await card('Your website on Google'));
    expect(
      again.getByText(
        'We found no searches between positions 11 and 100 with a known number of searches a month.'
      )
    ).toBeTruthy();
  });

  it('opens at the load form from the plan', async () => {
    servePlan({
      next: [{ kind: 'load_website', key: 'load_website', source: 'google' }],
      more: [],
    });
    show();
    await region("This week's plan");

    await press('Load my numbers: See the searches your website shows up for');

    const site = await region('Your website on Google');
    expect(document.activeElement).toBe(site);
    expect(sent('POST')).toEqual([]);
  });

  it('reads the plan again once the numbers are in', async () => {
    show();
    await card('Your website on Google');
    const before = planReads();

    await press('Update now for 4 credits');

    expect(planReads()).toBeGreaterThan(before);
  });
});
