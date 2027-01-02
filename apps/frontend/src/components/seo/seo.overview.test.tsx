import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import { uniqBy } from 'lodash';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  SeoChanges,
  SeoPlan,
  SeoPlanItem,
  SeoTrends,
  SeoVerdicts,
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
    mostSearched: false,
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

const ANSWERS: SeoVerdicts = {
  domain: 'acme.com',
  started: true,
  ai: {
    kind: 'not_yet',
    brand: 'Acme',
    named: 0,
    answered: 6,
    questions: 2,
    rival: { name: 'Buffer', count: 5 },
    date: '2026-12-28T06:00:00.000Z',
  },
  google: {
    kind: 'page',
    market: 'gb',
    searches: 66,
    page: 3,
    closest: { keyword: 'longer shorts', position: 29, volume: 170 },
    date: '2026-12-22T09:00:00.000Z',
  },
  site: {
    kind: 'yes',
    limited: false,
    wholeSite: false,
    score: 87,
    pages: { total: 50, problem: 0, warning: 8, fine: 42 },
    date: '2026-12-20T06:00:00.000Z',
  },
};

const UNCHECKED: SeoVerdicts = {
  domain: null,
  started: false,
  ai: { kind: 'unchecked' },
  google: { kind: 'unchecked' },
  site: { kind: 'unchecked' },
};

const answers = (patch: Partial<SeoVerdicts> = {}): SeoVerdicts => ({
  ...ANSWERS,
  ...patch,
});

// the steps are the server's to choose. Here each is the first of its area,
// and no load is suggested once one found nothing
const plan = (patch: Partial<SeoPlan> = {}): SeoPlan => {
  const made: Omit<SeoPlan, 'steps'> & Partial<SeoPlan> = {
    next: [ITEMS.compare, ITEMS.pageTwo, ITEMS.fixSite],
    more: [ITEMS.answer, ITEMS.rankFell],
    done: [],
    detail: { ai: null, ranks: null, searches: null, audit: null },
    verdicts: ANSWERS,
    ...patch,
  };
  const given = [...made.next, ...made.more].filter(
    (p) =>
      p.kind !== 'load_website' || made.verdicts.google.kind !== 'not_yet'
  );
  return {
    steps: Object.fromEntries(
      uniqBy(given, 'source').map((p) => [p.source, p])
    ),
    ...made,
  };
};

const ENGINES = [
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'gemini', label: 'Gemini' },
  { id: 'google_ai_overview', label: 'Google AI Overview' },
];

const SETUP = {
  brand: 'Shop',
  description: 'Sells things',
  questions: ['Which shop?', 'Where to buy?', 'What is cheapest?'],
  competitors: ['Rival'],
};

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
  // the four requests of a first run
  audit: () => Promise<unknown>;
  setup: () => Promise<unknown>;
  check: () => Promise<unknown>;
  icon: () => Promise<unknown>;
  strength: () => Promise<unknown>;
  cost: number;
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
// every request that starts something, in the order made
const started = () =>
  api.request.mock.calls
    // the look at a typed website is a POST that starts nothing
    .filter(
      ([path, options]) =>
        options?.method === 'POST' && path !== '/seo/website/icon'
    )
    .map(([path, options]) => [path, JSON.parse(options.body)]);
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
    audit: () => reply({ id: 'a1' }, 201),
    setup: () => reply(SETUP, 201),
    check: () => reply({ id: 'c1' }, 201),
    icon: () => reply({ reachable: true, icon: null }),
    strength: () => reply({ enabled: false }),
    cost: 1,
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
      if (options.method === 'POST') {
        return state.check();
      }
      return reply({
        credits: { left: 300, limit: 300, monthly: true },
        cost: { answer: state.cost },
        engines: ENGINES,
        checks: [],
        tracker: null,
      });
    }
    if (path === '/seo/setup') {
      return state.setup();
    }
    if (path === '/seo/website/icon') {
      return state.icon();
    }
    if (path === '/seo/strength') {
      return state.strength();
    }
    if (path === '/seo/audits') {
      return options.method === 'POST'
        ? state.audit()
        : reply({ maxPages: 50, perDay: 3, audits: [] });
    }
    if (path.startsWith('/seo/checks/')) {
      return reply({ id: 'c1', status: 'running', answers: [] });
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
// the numbers, the cards with their charts and lists and the other ideas are
// one press away
const openDetail = async () => {
  const toggle = await screen.findByRole('button', {
    name: /all tools and numbers/,
  });
  if (toggle.getAttribute('aria-expanded') === 'false') {
    fireEvent.click(toggle);
  }
};
// one of the three answers, opened
const answer = async (question: string) => {
  const block = await region(question);
  const toggle = within(block).getByRole('button', {
    name: new RegExp(`^${question.replace('?', '\\?')}`),
  });
  if (toggle.getAttribute('aria-expanded') === 'false') {
    fireEvent.click(toggle);
  }
  return within(block);
};
const AI = 'Does AI recommend you?';
const GOOGLE = 'Does Google show you?';
const SITE = 'Is your website healthy?';
// what a closed card is called starts with: a note may follow its answer
const named = (question: string, said: string) =>
  new RegExp(`^${`${question} ${said}`.replace(/\?/g, '\\?')}(\\.|$)`);
const tabs = () => screen.queryByRole('group', { name: 'SEO tools' });
// what one of the numbers says, with everything behind the fold still closed
const tile = async (name: string) => {
  await openDetail();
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
  it('opens the overview, with no tabs on top', async () => {
    show();

    expect(await region(AI)).toBeTruthy();
    expect(tabs()).toBeNull();
  });

  it('shows the tabs on every other one, which lead back', async () => {
    nav.push('/seo?tab=ai');
    show();

    expect(
      await screen.findByText('300 of 300 credits left this month')
    ).toBeTruthy();
    expect(await open()).toEqual(['AI search']);

    await press('Overview');

    expect(await region(AI)).toBeTruthy();
    expect(tabs()).toBeNull();
  });

  it('keeps every tool reachable from the overview', async () => {
    show();
    await openDetail();

    const links = within(
      screen.getByRole('navigation', { name: 'SEO tools' })
    ).getAllByRole('link');

    expect(links.map((p) => [p.textContent, p.getAttribute('href')])).toEqual([
      ['AI search', '/seo?tab=ai'],
      ['Keyword ideas', '/seo?tab=keywords'],
      ['Google rank', '/seo?tab=ranks'],
      ['Site check', '/seo?tab=site'],
    ]);
  });
});

const fresh = () => {
  serve(nothing({ website: { ...nothing().website, suggested: SHOP } }));
  servePlan({ verdicts: UNCHECKED });
};
const SHOP = { domain: 'shop.example', market: 'gb' as const };
const withCredits = (left: number, monthly = true) =>
  serve(
    nothing({
      credits: { left, limit: monthly ? 300 : 30, monthly },
      website: { ...nothing().website, suggested: SHOP },
    })
  );
const HEADING = 'Three questions about your website';
const COUNTRY = 'Check Google in';
const begin = async () => {
  await screen.findByRole('heading', { level: 1, name: HEADING });
  const button = screen.getByRole('button', { name: 'Check my website' });
  await vi.waitFor(() => expect(button.hasAttribute('disabled')).toBe(false));
  await act(async () => {
    fireEvent.click(button);
  });
};

describe('the first visit', () => {
  beforeEach(fresh);

  it('says so when the price of an answer cannot be read', async () => {
    const served = api.request.getMockImplementation()!;
    api.request.mockImplementation((asked: string, options?: RequestInit) =>
      asked === '/seo/checks' ? reply({}, 500) : served(asked, options)
    );
    show();

    expect(
      await screen.findByText('Could not load the overview.')
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('says why what was tried before gave nothing', async () => {
    const reason = 'This website turned our checker away (error 403).';
    servePlan({
      next: [],
      more: [],
      verdicts: {
        ...UNCHECKED,
        domain: 'refused.example',
        site: { kind: 'failed', date: '2026-12-27T09:00:00.000Z', reason },
      },
    });
    show();

    expect(await screen.findByText(reason, { exact: false })).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Your website').value).toBe(
      'refused.example'
    );
  });

  it('asks for the website and the country, and nothing else', async () => {
    show();

    expect(
      await screen.findByRole('heading', { level: 1, name: HEADING })
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Does AI recommend you? Does Google show you? Is your website healthy?'
      )
    ).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Your website').value).toBe(
      'shop.example'
    );
    expect(
      await screen.findByText(
        'Takes a few minutes. Uses up to 10 of your 300 credits this month.'
      )
    ).toBeTruthy();
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    expect(screen.getByLabelText<HTMLSelectElement>(COUNTRY).value).toBe('gb');
    // the website answered, so nothing offers to clear it
    expect(await screen.findByText('Website found')).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(tabs()).toBeNull();
    expect(screen.queryByText(/credits left/)).toBeNull();
    expect(screen.queryByRole('region', { name: AI })).toBeNull();
  });

  it('says the cost the prices give', async () => {
    serve(
      nothing({
        website: {
          ...nothing().website,
          prices: { load: 5, history: 17 },
          suggested: SHOP,
        },
      })
    );
    state.cost = 2;
    show();

    expect(
      await screen.findByText(
        'Takes a few minutes. Uses up to 17 of your 300 credits this month.'
      )
    ).toBeTruthy();
  });

  it('says what the credits do not cover', async () => {
    withCredits(5, false);
    show();

    expect(
      await screen.findByText(
        'Takes a few minutes. Uses up to 3 of your 5 free credits.'
      )
    ).toBeTruthy();
    expect(
      screen.getByText('Your credits cover 1 AI question instead of 2.')
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Not enough credits for your Google numbers: they need 4, so we skip them.'
      )
    ).toBeTruthy();
    // no Google, so no country to check it in
    expect(screen.queryByLabelText(COUNTRY)).toBeNull();
  });

  it('checks the website for free without credits', async () => {
    withCredits(0);
    show();

    expect(
      await screen.findByText('Takes a few minutes. The website check is free.')
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Not enough credits to ask AI: it needs 3, so we skip it.'
      )
    ).toBeTruthy();
  });

  const TOOLS = [
    ['AI search', '/seo?tab=ai'],
    ['Keyword ideas', '/seo?tab=keywords'],
    ['Google rank', '/seo?tab=ranks'],
    ['Site check', '/seo?tab=site'],
  ];
  const links = () =>
    within(screen.getByRole('navigation', { name: 'SEO tools' }))
      .getAllByRole('link')
      .map((p) => [p.textContent, p.getAttribute('href')]);

  it('leads to the tools and what was run in them before', async () => {
    show();
    await screen.findByRole('heading', { level: 1, name: HEADING });

    expect(links()).toEqual(TOOLS);
  });

  it('leads to the tools when the overview cannot be read', async () => {
    state.trends = () => reply({}, 500);
    show();

    expect(
      await screen.findByText('Could not load the overview.')
    ).toBeTruthy();
    expect(links()).toEqual(TOOLS);
  });

  it('offers more credits where they do not cover everything', async () => {
    serve(
      nothing({
        credits: { left: 5, limit: 30, monthly: false, canBuy: true },
        website: { ...nothing().website, suggested: SHOP },
      })
    );
    show();

    expect(
      await screen.findByRole('button', { name: 'Upgrade to Post0 Pro' })
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Get more credits' })
    ).toBeTruthy();
  });

  it('neither prices nor asks AI where the checks cannot run', async () => {
    serve(
      nothing({
        website: { ...nothing().website, suggested: SHOP, enabled: false },
      })
    );
    show();

    expect(
      await screen.findByText('Takes a few minutes. The website check is free.')
    ).toBeTruthy();
    expect(
      screen.getByText('AI checks are not available right now, so we skip them.')
    ).toBeTruthy();

    await begin();

    expect(started().map(([path]) => path)).toEqual(['/seo/audits']);
  });

  it('keeps the website and country typed when nothing could start', async () => {
    const refused = () => reply({ message: 'Not now.' }, 422);
    state.audit = refused;
    state.setup = refused;
    state.load = refused;
    show();
    await screen.findByText(/Uses up to 10/);
    type('Your website', 'typed.example');
    fireEvent.change(screen.getByLabelText(COUNTRY), {
      target: { value: 'de' },
    });

    await begin();

    expect(screen.getByLabelText<HTMLInputElement>('Your website').value).toBe(
      'typed.example'
    );
    expect(screen.getByLabelText<HTMLSelectElement>(COUNTRY).value).toBe('de');
  });

  it('says why AI was not asked when a limit was hit', async () => {
    const limit = 'You filled in from a website a lot today. Try again tomorrow.';
    state.setup = () => reply({ message: limit }, 429);
    show();

    await begin();

    expect(screen.getByText(`We did not ask AI. ${limit}`)).toBeTruthy();
  });

  it('moves the keyboard to the answers once the check starts', async () => {
    state.setup = () => new Promise(() => undefined);
    show();

    await begin();

    expect(document.activeElement).toBe(
      screen.getByRole('group', { name: 'Your answers' })
    );
  });

  it('checks the website typed even when the lookup could not open it', async () => {
    state.icon = () => reply({ reachable: false });
    show();
    expect(
      await screen.findByText(/^We could not open this website\./)
    ).toBeTruthy();

    await begin();

    expect(started()[0]).toEqual(['/seo/audits', { domain: 'shop.example' }]);
    expect(started()).toHaveLength(4);
  });

  it('checks the website while the lookup has not answered', async () => {
    state.icon = () => new Promise(() => undefined);
    show();

    await begin();

    expect(started()[0]).toEqual(['/seo/audits', { domain: 'shop.example' }]);
    expect(started()).toHaveLength(4);
  });

  it('asks for a website it can read', async () => {
    show();
    await screen.findByText(/Uses up to 10/);
    type('Your website', 'not a website');

    await press('Check my website');

    expect(screen.getByText('Write a website like example.com.')).toBeTruthy();
    expect(started()).toEqual([]);
  });
});

describe('the first run', () => {
  beforeEach(fresh);

  it('starts all three with the requests the tools make', async () => {
    show();

    await begin();

    expect(started()).toEqual([
      ['/seo/audits', { domain: 'shop.example' }],
      ['/seo/setup', { domain: 'shop.example' }],
      [
        '/seo/checks',
        {
          brand: 'Shop',
          domain: 'shop.example',
          competitors: ['Rival'],
          questions: ['Which shop?', 'Where to buy?'],
          engines: ['chatgpt', 'gemini', 'google_ai_overview'],
        },
      ],
      ['/seo/overview/site', { domain: 'shop.example', market: 'gb' }],
    ]);
  });

  it('loads the Google numbers of the country chosen', async () => {
    show();
    await screen.findByText(/Uses up to 10/);
    fireEvent.change(screen.getByLabelText(COUNTRY), {
      target: { value: 'de' },
    });

    await begin();

    expect(started().at(-1)).toEqual([
      '/seo/overview/site',
      { domain: 'shop.example', market: 'de' },
    ]);
  });

  // what the plan says once the free step is over, as another tab or the page
  // before this one left it
  const meanwhile = (verdicts: Partial<SeoVerdicts>) => {
    state.audit = () => {
      servePlan({
        verdicts: answers({ domain: 'shop.example', ...verdicts }),
      });
      return reply({ id: 'a1' }, 201);
    };
  };
  const paths = () => started().map(([path]) => path);
  const AUDIT = '/seo/audits';
  const ASK = ['/seo/setup', '/seo/checks'];
  const LOAD = '/seo/overview/site';

  it.each([
    ['answered both', {}, [AUDIT]],
    [
      'being asked of AI',
      {
        ai: { kind: 'checking', checkId: 'c9' },
        google: { kind: 'unchecked' },
      },
      [AUDIT, LOAD],
    ],
    [
      'loaded from Google',
      { ai: { kind: 'unchecked' } },
      [AUDIT, ...ASK],
    ],
    [
      'being loaded from Google',
      { ai: { kind: 'unchecked' }, google: { kind: 'checking' } },
      [AUDIT, ...ASK],
    ],
    [
      'that failed',
      {
        ai: {
          kind: 'failed',
          date: '2026-12-28T11:00:00.000Z',
          reason: null,
        },
        google: { kind: 'unchecked' },
      },
      [AUDIT, ...ASK, LOAD],
    ],
    ['of another website', { domain: 'other.example' }, [AUDIT, ...ASK, LOAD]],
  ] satisfies [string, Partial<SeoVerdicts>, string[]][])(
    'does not pay again for what is %s',
    async (_, verdicts, expected) => {
      meanwhile(verdicts);
      show();

      await begin();

      expect(paths()).toEqual(expected);
    }
  );

  it('looks again after reading the website, which takes a while', async () => {
    state.setup = () => {
      servePlan({
        verdicts: answers({
          domain: 'shop.example',
          ai: { kind: 'checking', checkId: 'c9' },
          google: { kind: 'unchecked' },
        }),
      });
      return reply(SETUP, 201);
    };
    show();

    await begin();

    expect(paths()).toEqual([AUDIT, '/seo/setup', LOAD]);
  });

  it('pays for nothing it cannot check first', async () => {
    state.audit = () => {
      state.plan = () => reply({}, 500);
      return reply({ id: 'a1' }, 201);
    };
    show();

    await begin();

    expect(paths()).toEqual([AUDIT]);
    expect(
      screen.getByText(
        'We could not see what you already have, so we did not ask AI. Try it in AI search.'
      )
    ).toBeTruthy();
    expect(
      screen.getByText(
        'We could not see what you already have, so we did not load your Google numbers.'
      )
    ).toBeTruthy();
  });

  it('pays for nothing more once the page is left', async () => {
    let finish: (value: unknown) => void;
    state.setup = () => new Promise((resolve) => (finish = resolve));
    const page = show();
    await begin();

    page.unmount();
    await act(async () => {
      finish(await reply(SETUP));
    });

    expect(paths()).toEqual([AUDIT, '/seo/setup']);
  });

  it('holds the load button while it is to load the numbers itself', async () => {
    let finish: (value: unknown) => void;
    state.setup = () => new Promise((resolve) => (finish = resolve));
    // the free check is in, so the answers stay once the run is over
    meanwhile({
      ai: { kind: 'unchecked' },
      google: { kind: 'unchecked' },
      site: { kind: 'checking' },
    });
    show();
    await begin();

    const numbers = within(await card('Your website on Google'));
    const load = () =>
      numbers.getByRole('button', { name: /Load my numbers/ });
    expect(load().hasAttribute('disabled')).toBe(true);
    const wait = 'The first check is loading these numbers. Wait for it.';
    expect(numbers.getByText(wait)).toBeTruthy();

    await act(async () => {
      finish(await reply(SETUP));
    });

    await vi.waitFor(() =>
      expect(load().hasAttribute('disabled')).toBe(false)
    );
    expect(numbers.queryByText(wait)).toBeNull();
  });

  it('asks what the credits cover, and no more', async () => {
    withCredits(3);
    show();

    await begin();

    expect(started().map(([path]) => path)).toEqual([
      '/seo/audits',
      '/seo/setup',
      '/seo/checks',
    ]);
    expect(started()[2][1].questions).toEqual(['Which shop?']);
    expect(
      screen.getByText(
        'Not enough credits for your Google numbers: they need 4, so we skip them.'
      )
    ).toBeTruthy();
  });

  it('runs the free check alone without credits', async () => {
    withCredits(0);
    show();

    await begin();

    expect(started().map(([path]) => path)).toEqual(['/seo/audits']);
  });

  it('names the step it is on and what is still to come', async () => {
    let finish: (value: unknown) => void;
    state.setup = () => new Promise((resolve) => (finish = resolve));
    show();

    await begin();

    expect(screen.getByText('Reading your website')).toBeTruthy();
    for (const question of [AI, GOOGLE]) {
      expect(
        within(await region(question)).getByText('Still checking')
      ).toBeTruthy();
    }
    expect(tabs()).toBeNull();

    await act(async () => {
      finish(await reply(SETUP));
    });

    expect(screen.queryByText('Reading your website')).toBeNull();
  });

  const NO_QUESTIONS =
    'We could not get questions from your website, so we did not ask AI.';

  it('says which part failed and why, and does the rest', async () => {
    state.setup = () => reply({ message: 'We cannot read it.' }, 422);
    state.load = () => reply({ message: 'No numbers yet.' }, 422);
    servePlan({ verdicts: UNCHECKED });
    state.audit = () => {
      servePlan({
        verdicts: answers({
          domain: 'shop.example',
          ai: { kind: 'unchecked' },
          google: { kind: 'unchecked' },
          site: { kind: 'checking' },
        }),
      });
      return reply({ id: 'a1' }, 201);
    };
    show();

    await begin();

    // the server's words are about a form, which is not on this screen
    expect(screen.queryByText(/We cannot read it\./)).toBeNull();
    expect(screen.getByText(new RegExp(NO_QUESTIONS))).toBeTruthy();
    expect(screen.getByText(/No numbers yet\./)).toBeTruthy();
    expect(within(await region(SITE)).getByText('Still checking')).toBeTruthy();
    expect(within(await region(AI)).getByText('Not checked yet')).toBeTruthy();
    expect(started().map(([path]) => path)).toEqual([
      '/seo/audits',
      '/seo/setup',
      '/seo/overview/site',
    ]);
  });

  it('adds no note to a question that got its answer', async () => {
    state.load = () => reply({ message: 'No numbers yet.' }, 422);
    state.audit = () => {
      servePlan({
        verdicts: answers({
          domain: 'shop.example',
          google: {
            kind: 'not_yet',
            market: 'gb',
            searches: 0,
            date: '2026-12-28T11:00:00.000Z',
          },
        }),
      });
      return reply({ id: 'a1' }, 201);
    };
    show();

    await begin();

    expect(within(await region(GOOGLE)).getByText('Not yet')).toBeTruthy();
    expect(screen.queryByText(/No numbers yet\./)).toBeNull();
  });

  it('does not ask AI about a brand it could not tell', async () => {
    state.setup = () => reply({ ...SETUP, brand: '' });
    show();

    await begin();

    expect(
      screen.getByText(
        /We could not tell your brand and questions from your website/
      )
    ).toBeTruthy();
    expect(started().map(([path]) => path)).not.toContain('/seo/checks');
  });

  it('keeps the first visit when nothing could be started', async () => {
    const fail = () => reply({ message: 'Try later.' }, 503);
    state.audit = fail;
    state.setup = fail;
    state.load = fail;
    show();

    await begin();

    expect(
      screen.getByRole('heading', { level: 1, name: HEADING })
    ).toBeTruthy();
    expect(screen.getAllByText(/Try later\./)).toHaveLength(2);
    expect(screen.getByText(NO_QUESTIONS)).toBeTruthy();
  });

  it('keeps going while another tab is open', async () => {
    let finish: (value: unknown) => void;
    state.setup = () => new Promise((resolve) => (finish = resolve));
    show();
    await begin();

    await act(async () => {
      nav.push('/seo?tab=keywords');
    });
    await act(async () => {
      finish(await reply(SETUP));
    });

    expect(started().map(([path]) => path)).toContain('/seo/overview/site');
  });
});

describe('the three answers', () => {
  it('shows website strength below them, above the rest', async () => {
    state.strength = () =>
      reply({
        enabled: true,
        max: 5,
        today: '2026-12-28',
        sites: [],
        suggested: null,
      });
    show();

    const strength = await region('Website strength');

    const after = (first: Node, second: Node) =>
      !!(
        first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
      );
    expect(
      after(screen.getByRole('group', { name: 'Your answers' }), strength)
    ).toBe(true);
    expect(
      after(
        strength,
        screen.getByRole('button', { name: /all tools and numbers/ })
      )
    ).toBe(true);
  });

  // the first screen for a website has no such section, an old check does not
  // bring that screen back
  it('shows website strength for a website checked long ago', async () => {
    state.strength = () =>
      reply({
        enabled: true,
        max: 5,
        today: '2026-12-28',
        sites: [],
        suggested: null,
      });
    const long = '2026-01-05T06:00:00.000Z';
    servePlan({
      verdicts: answers({
        ai: { ...ANSWERS.ai, date: long } as SeoVerdicts['ai'],
        google: { ...ANSWERS.google, date: long } as SeoVerdicts['google'],
        site: { ...ANSWERS.site, date: long } as SeoVerdicts['site'],
      }),
    });
    show();

    expect(await region('Website strength')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Your answers' })).toBeTruthy();
  });

  it('says the website, when it was checked and the three answers', async () => {
    show();

    expect(await screen.findByText('acme.com · Checked today')).toBeTruthy();
    expect(screen.getByText('Tap an answer to see what to do.')).toBeTruthy();
    for (const [question, said, color] of [
      [AI, 'Not yet', 'text-post0-accent'],
      [GOOGLE, 'Only on page 3', 'text-post0-amber-ink'],
      [SITE, 'Yes, 87 of 100', 'text-post0-green-ink'],
    ]) {
      const block = within(await region(question));
      expect(block.getByText(said).className).toContain(color);
      expect(
        block
          .getByRole('button', {
            name: named(question, said),
          })
          .getAttribute('aria-expanded')
      ).toBe('false');
    }
    expect(screen.queryByText(/credits left/)).toBeNull();
    expect(screen.queryByRole('region', { name: 'Your numbers' })).toBeNull();
  });

  it('names the country of the Google answer while closed', async () => {
    show();

    const google = within(await region(GOOGLE));
    const said = `United Kingdom (English) · Checked ${day(
      '2026-12-22T09:00:00.000Z'
    )}`;

    expect(google.getByText(said)).toBeTruthy();
    expect(
      google
        .getByRole('button', {
          name: `${GOOGLE} Only on page 3. ${said}`,
        })
        .getAttribute('aria-expanded')
    ).toBe('false');
    expect(within(await region(SITE)).queryByText(/English/)).toBeNull();
  });

  it('offers another country where Google shows nothing', async () => {
    serve(
      full({
        website: website({
          points: [month('2026-12', 0, 0)],
          change: { keywords: NONE, visits: NONE },
        }),
      })
    );
    servePlan({
      verdicts: answers({
        google: {
          kind: 'not_yet',
          market: 'gb',
          searches: 0,
          date: '2026-12-28T11:00:00.000Z',
        },
      }),
      steps: {
        google: {
          kind: 'other_country',
          domain: 'acme.com',
          market: 'gb',
          key: 'other_country:acme.com:gb',
          source: 'google',
        },
      },
    });
    show();
    const google = await answer(GOOGLE);

    expect(google.getByText('Try another country')).toBeTruthy();
    expect(
      google.getByText(
        'We only looked in United Kingdom (English). If your buyers are somewhere else, check there.'
      )
    ).toBeTruthy();
    fireEvent.click(
      google.getByRole('button', {
        name: 'Choose a country: Try another country',
      })
    );

    const numbers = within(await region('Your website on Google'));
    expect(numbers.getByLabelText('Country and language')).toBeTruthy();
    expect(
      numbers.getByRole('button', { name: /Load my numbers/ })
    ).toBeTruthy();
  });

  it('opens one with its numbers and the next step, and closes it', async () => {
    show();

    const ai = await answer(AI);

    expect(
      ai.getByText('We asked 2 questions your buyers ask.', { exact: false })
    ).toBeTruthy();
    expect(
      ai.getByText('AI named Buffer in 5 answers and Acme in 0.', {
        exact: false,
      })
    ).toBeTruthy();
    expect(ai.getByRole('heading', { name: COMPARE })).toBeTruthy();
    expect(
      ai.getByRole('link', { name: `Make a video: ${COMPARE}` })
    ).toBeTruthy();
    expect(ai.getByRole('button', { name: `Done: ${COMPARE}` })).toBeTruthy();
    expect(ai.queryByText('Answer "schedule posts from ChatGPT"')).toBeNull();

    fireEvent.click(ai.getByRole('button', { name: /^Does AI/ }));

    expect(ai.queryByRole('heading', { name: COMPARE })).toBeNull();
  });

  it('gives the closest search of Google and the fix of the website', async () => {
    show();

    const google = await answer(GOOGLE);
    expect(
      google.getByText(
        'Google, United Kingdom (English): you show up for 66 searches, none on page 1.',
        { exact: false }
      )
    ).toBeTruthy();
    expect(
      google.getByText(
        'The closest is "longer shorts" at position 29, with 170 searches a month.',
        { exact: false }
      )
    ).toBeTruthy();
    expect(google.getByRole('heading', { name: PAGE_TWO })).toBeTruthy();

    const site = await answer(SITE);
    expect(
      site.getByText(
        'We read 50 pages. Pages with a problem: 0. Pages with something smaller to fix: 8.',
        { exact: false }
      )
    ).toBeTruthy();
    expect(
      site.getByRole('heading', { name: 'Title is too long' })
    ).toBeTruthy();
  });

  const counted = { market: 'gb' as const, date: '2026-12-27T09:00:00.000Z' };
  const GOOGLE_UK = 'Google, United Kingdom (English):';

  it.each([
    [
      { kind: 'page_one', searches: 1, top10: 1 },
      `${GOOGLE_UK} you show up for 1 search, and it is on page 1.`,
    ],
    [
      { kind: 'page_one', searches: 5, top10: 5 },
      `${GOOGLE_UK} you show up for 5 searches, all of them on page 1.`,
    ],
    [
      { kind: 'page', searches: 1, page: 2, closest: null },
      `${GOOGLE_UK} you show up for 1 search, and it is not on page 1.`,
    ],
    [
      { kind: 'beyond', searches: 1 },
      `${GOOGLE_UK} you show up for 1 search, and it is not on the first 2 pages.`,
    ],
    [
      { kind: 'tracked', weekly: true, checked: 1, top10: 1, best: null },
      `${GOOGLE_UK} we looked at the 1 search you track. You are on page 1 for it.`,
    ],
    [
      { kind: 'tracked', weekly: true, checked: 1, top10: 0, best: null },
      `${GOOGLE_UK} we looked at the 1 search you track. We did not find your website for it. We looked at the first 30 results.`,
    ],
  ] as const)('counts one and all in plain words, %j', async (found, said) => {
    servePlan({
      verdicts: answers({ google: { ...counted, ...found } }),
    });
    show();

    expect(
      (await answer(GOOGLE)).getByText(said, { exact: false })
    ).toBeTruthy();
  });

  it('writes a large number as the rest of the page does', async () => {
    servePlan({
      verdicts: answers({
        google: {
          kind: 'page',
          market: 'gb',
          searches: 1240,
          page: 2,
          closest: { keyword: 'longer shorts', position: 14, volume: 1300 },
          date: '2026-12-22T09:00:00.000Z',
        },
      }),
    });
    show();

    const block = await answer(GOOGLE);

    expect(block.getByText(/you show up for 1,240 searches/)).toBeTruthy();
    expect(block.getByText(/with 1,300 searches a month/)).toBeTruthy();
  });

  const note = async (question: string) =>
    within(await region(question)).queryByText(/(Checked|tried) |\(English\)/)
      ?.textContent ?? '';

  it('dates on each card an answer from another day than the header', async () => {
    show();

    expect(await screen.findByText('acme.com · Checked today')).toBeTruthy();
    expect(await note(AI)).toBe('');
    expect(await note(GOOGLE)).toBe(
      `United Kingdom (English) · Checked ${day('2026-12-22T09:00:00.000Z')}`
    );
    expect(await note(SITE)).toBe(
      `Checked ${day('2026-12-20T06:00:00.000Z')}`
    );
    // said on the card, so not again inside it
    expect((await answer(SITE)).queryByText(/From \d/)).toBeNull();
  });

  it('dates an answer that a newer try did not replace', async () => {
    const date = '2026-12-28T06:00:00.000Z';
    servePlan({
      verdicts: answers({
        site: {
          kind: 'yes',
          limited: false,
          wholeSite: false,
          score: 92,
          pages: { total: 50, problem: 0, warning: 4, fine: 46 },
          date,
          missed: { kind: 'failed', date, reason: null },
        },
      }),
    });
    show();

    expect(await note(SITE)).toBe(`Checked ${day(date)}`);
  });

  it('says on the card when an out of date or failed try was', async () => {
    const date = '2026-11-01T09:00:00.000Z';
    servePlan({
      verdicts: answers({
        ai: { kind: 'unanswered', date },
        google: { kind: 'stale', date, market: 'gb' },
        site: { kind: 'failed', date, reason: null },
      }),
    });
    show();

    expect(await note(AI)).toBe(`Last tried ${day(date)}`);
    expect(await note(GOOGLE)).toBe(
      `United Kingdom (English) · Last checked ${day(date)}`
    );
    expect(await note(SITE)).toBe(`Last tried ${day(date)}`);
  });

  const NOT_READ =
    'We could not read the numbers. Nothing was charged. Please try again later.';

  it('says that an answer is out of date, and from when', async () => {
    const date = '2026-10-05T09:00:00.000Z';
    servePlan({
      verdicts: answers({
        ai: { kind: 'stale', date },
        google: { kind: 'stale', date, market: 'gb' },
        site: { kind: 'stale', date },
      }),
      steps: {
        google: {
          kind: 'update_website',
          domain: 'acme.com',
          measuredAt: date,
          key: 'update_website',
          source: 'google',
        },
      },
    });
    show();

    for (const [question, sentence] of [
      [AI, `We last asked AI on ${day(date)}.`],
      [GOOGLE, `Your Google numbers are from ${day(date)}.`],
      [SITE, `We last checked your website on ${day(date)}.`],
    ]) {
      const block = await answer(question);
      expect(
        block.getByRole('button', { name: named(question, 'Out of date') })
      ).toBeTruthy();
      expect(block.getByText(sentence, { exact: false })).toBeTruthy();
      expect(block.queryByText(/have not/)).toBeNull();
    }
    const google = await answer(GOOGLE);
    expect(
      google.getByRole('heading', { name: 'Update your Google numbers' })
    ).toBeTruthy();
    expect(
      google.getByRole('button', { name: /^Update my numbers/ })
    ).toBeTruthy();
  });

  it('says that what it tried failed, and why', async () => {
    const date = '2026-12-27T09:00:00.000Z';
    const reason = 'This website turned our checker away (error 403).';
    servePlan({
      verdicts: answers({
        ai: { kind: 'failed', date, reason: null },
        google: { kind: 'failed', date, reason: NOT_READ },
        site: { kind: 'failed', date, reason },
      }),
    });
    show();

    for (const [question, sentence] of [
      [AI, 'but no assistant could answer. You were not charged.'],
      [GOOGLE, NOT_READ],
      [SITE, reason],
    ]) {
      const block = await answer(question);
      expect(
        block.getByRole('button', { name: named(question, 'The last try failed') })
      ).toBeTruthy();
      expect(block.getByText(sentence, { exact: false })).toBeTruthy();
      expect(block.queryByText(/have not/)).toBeNull();
    }
  });

  it('says when no assistant gave an answer', async () => {
    servePlan({
      verdicts: answers({
        ai: { kind: 'unanswered', date: '2026-12-27T09:00:00.000Z' },
      }),
    });
    show();

    const block = await answer(AI);

    expect(
      block.getByRole('button', { name: named(AI, 'No answer came back') })
    ).toBeTruthy();
    expect(
      block.getByText(/but no assistant gave an answer/)
    ).toBeTruthy();
  });

  it('keeps an older answer and says a newer try did not work', async () => {
    const date = '2026-12-27T09:00:00.000Z';
    servePlan({
      verdicts: answers({
        google: {
          ...(ANSWERS.google as Extract<SeoVerdicts['google'], { kind: 'page' }>),
          missed: { kind: 'failed', date, reason: NOT_READ },
        },
        site: {
          ...(ANSWERS.site as Extract<SeoVerdicts['site'], { score: number }>),
          missed: { kind: 'partial', date, reason: null },
        },
      }),
    });
    show();

    expect(
      (await answer(GOOGLE)).getByText(
        `A newer try on ${day(date)} did not work. ${NOT_READ}`,
        { exact: false }
      )
    ).toBeTruthy();
    expect(
      (await answer(SITE)).getByText(
        `A newer check on ${day(date)} was cut short.`,
        { exact: false }
      )
    ).toBeTruthy();
  });

  it.each([
    [
      { top10: 2, best: { keyword: 'longer shorts', position: 4 } },
      'Yes, on page 1 for 2 of 5 searches',
      'You are on page 1 for 2 of them.',
    ],
    [
      { top10: 0, best: { keyword: 'longer shorts', position: 14 } },
      'Only on page 2',
      'The closest is "longer shorts" at position 14.',
    ],
    [
      { top10: 0, best: null },
      'Not yet',
      'We did not find your website for any of them.',
    ],
  ])(
    'answers Google from the searches tracked, %j',
    async (found, short, sentence) => {
      servePlan({
        verdicts: answers({
          google: {
            kind: 'tracked',
            weekly: true,
            market: 'gb',
            checked: 5,
            date: '2026-12-27T09:00:00.000Z',
            ...found,
          },
        }),
      });
      show();

      const block = await answer(GOOGLE);

      expect(
        block.getByRole('button', { name: named(GOOGLE, short) })
      ).toBeTruthy();
      expect(
        block.getByText(
          'Google, United Kingdom (English): we looked at the 5 searches you track.',
          { exact: false }
        )
      ).toBeTruthy();
      expect(block.getByText(sentence, { exact: false })).toBeTruthy();
    }
  );

  it('says why the step’s search was picked over the nearest one', async () => {
    servePlan({
      steps: {
        google: {
          ...(ITEMS.pageTwo as Extract<SeoPlanItem, { kind: 'page_two' }>),
          mostSearched: true,
        },
      },
    });
    show();

    expect(
      (await answer(GOOGLE)).getByText(
        'It is the most searched one close to page 1.',
        { exact: false }
      )
    ).toBeTruthy();
  });

  const healthy = ANSWERS.site as Extract<
    SeoVerdicts['site'],
    { score: number }
  >;

  it.each([
    [{ kind: 'weak' as const, score: 60 }, 'Not quite, 60 of 100'],
    [{ kind: 'hidden' as const, score: 90 }, 'No, hidden from Google'],
  ])('answers %j about the website', async (found, short) => {
    servePlan({ verdicts: answers({ site: { ...healthy, ...found } }) });
    show();

    expect(
      (await answer(SITE)).getByRole('button', { name: named(SITE, short) })
    ).toBeTruthy();
  });

  it.each([
    [
      { wholeSite: true },
      { total: 4, problem: 0, warning: 0, fine: 4 },
      'No single page has anything to fix, but the website as a whole does.',
    ],
    [
      { limited: true },
      { total: 50, problem: 0, warning: 0, fine: 50 },
      'We read 50 pages, the most one check reads.',
    ],
  ])('says %j of what it read', async (found, pages, sentence) => {
    servePlan({
      verdicts: answers({ site: { ...healthy, pages, ...found } }),
    });
    show();

    expect(
      (await answer(SITE)).getByText(sentence, { exact: false })
    ).toBeTruthy();
  });

  const ai = ANSWERS.ai as Extract<SeoVerdicts['ai'], { brand: string }>;
  const facts = {
    market: 'gb' as const,
    searches: 66,
    date: '2026-12-22T09:00:00.000Z',
  };
  const scored = {
    limited: false,
    wholeSite: false,
    pages: { total: 50, problem: 1, warning: 0, fine: 49 },
    date: '2026-12-20T06:00:00.000Z',
  };
  it.each<[string, Partial<SeoVerdicts>, string]>([
    [
      AI,
      { ai: { ...ai, kind: 'sometimes', named: 1 } },
      'Sometimes, 1 of 6 answers',
    ],
    [AI, { ai: { ...ai, kind: 'yes', named: 4 } }, 'Yes, in 4 of 6 answers'],
    [AI, { ai: { kind: 'checking', checkId: 'c1' } }, 'Still checking'],
    [AI, { ai: { kind: 'unchecked' } }, 'Not checked yet'],
    [
      GOOGLE,
      { google: { kind: 'page_one', ...facts, top10: 5 } },
      'Yes, on page 1 for 5 searches',
    ],
    [
      GOOGLE,
      { google: { kind: 'beyond', ...facts } },
      'Not on the first 2 pages',
    ],
    [GOOGLE, { google: { kind: 'not_yet', ...facts, searches: 0 } }, 'Not yet'],
    [GOOGLE, { google: { kind: 'shown', ...facts } }, 'Shown for 66 searches'],
    [GOOGLE, { google: { kind: 'checking' } }, 'Still checking'],
    [GOOGLE, { google: { kind: 'unchecked' } }, 'Not checked yet'],
    [
      SITE,
      { site: { kind: 'mostly', score: 60, ...scored } },
      'Mostly, 60 of 100',
    ],
    [SITE, { site: { kind: 'no', score: 30, ...scored } }, 'No, 30 of 100'],
    [
      SITE,
      { site: { kind: 'partial', pages: 12, date: scored.date } },
      'Not fully checked',
    ],
    [SITE, { site: { kind: 'checking' } }, 'Still checking'],
    [SITE, { site: { kind: 'unchecked' } }, 'Not checked yet'],
  ])('answers "%s" %j with "%s"', async (question, patch, said) => {
    servePlan({ verdicts: answers(patch) });
    show();

    expect(within(await region(question)).getByText(said)).toBeTruthy();
  });

  it('reads a running AI check, so that its answers come in', async () => {
    servePlan({
      verdicts: answers({ ai: { kind: 'checking', checkId: 'c1' } }),
    });
    show();

    const block = await answer(AI);

    await vi.waitFor(() =>
      expect(
        api.request.mock.calls.filter(([path]) => path === '/seo/checks/c1')
      ).not.toHaveLength(0)
    );
    // no advice from before the check that is running
    expect(block.queryByRole('heading', { name: COMPARE })).toBeNull();
    // the date of the newest answer that is in
    expect(
      screen.getByText(`acme.com · Checked ${day('2026-12-22T09:00:00.000Z')}`)
    ).toBeTruthy();
  });

  // the server collects the answers only when the running check is read
  it.each([
    ['AI check', '/seo/checks/c1', { ai: { kind: 'checking', checkId: 'c1' } }],
    ['website check', '/seo/audits', { site: { kind: 'checking' } }],
  ] as const)('keeps reading a running %s', async (_, path, patch) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
    const served = api.request.getMockImplementation()!;
    api.request.mockImplementation((asked: string, options?: RequestInit) =>
      asked === '/seo/audits'
        ? reply({ maxPages: 50, perDay: 3, audits: [{ status: 'running' }] })
        : served(asked, options)
    );
    servePlan({ verdicts: answers(patch) });
    show();
    const reads = () =>
      api.request.mock.calls.filter(([asked]) => asked === path).length;
    await vi.waitFor(() => expect(reads()).toBe(1));

    await act(() => vi.advanceTimersByTimeAsync(25000));

    expect(reads()).toBeGreaterThan(2);
  });

  const SLOW = 'This is taking longer than usual.';
  const pass = (minutes: number) =>
    act(() => vi.advanceTimersByTimeAsync(minutes * 60000));

  it.each([
    [
      'AI check',
      '/seo/checks/c1',
      { ai: { kind: 'checking', checkId: 'c1' } },
    ],
    ['website check', '/seo/audits', { site: { kind: 'checking' } }],
  ] as const)(
    'asks about a running %s less and less, then stops and says so',
    async (_, path, patch) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
      const served = api.request.getMockImplementation()!;
      api.request.mockImplementation((asked: string, options?: RequestInit) =>
        asked === '/seo/audits'
          ? reply({
              maxPages: 50,
              perDay: 3,
              audits: [{ status: 'running' }],
            })
          : served(asked, options)
      );
      servePlan({ verdicts: answers(patch) });
      show();
      const reads = () =>
        api.request.mock.calls.filter(([asked]) => asked === path).length;
      await region(AI);

      await pass(2);
      const early = planReads();
      // every 5 seconds at first
      expect(early).toBeGreaterThan(20);
      await pass(2);
      // every 30 seconds after that
      expect(planReads() - early).toBeLessThan(7);
      expect(screen.queryByText(SLOW)).toBeNull();

      await pass(7);
      expect(screen.getByText(SLOW)).toBeTruthy();
      const last = [planReads(), reads()];
      await pass(30);
      expect([planReads(), reads()]).toEqual(last);

      await press('Check again');
      await pass(0.5);

      expect(planReads()).toBeGreaterThan(last[0]);
      expect(reads()).toBeGreaterThan(last[1]);
      expect(screen.queryByText(SLOW)).toBeNull();
    }
  );

  it('shows under each answer the step the plan chose for it', async () => {
    // the plan reads these from the website the answers are about
    servePlan({ steps: { site: ITEMS.fixSite } });
    show();

    const block = await answer(GOOGLE);
    expect(block.queryByRole('heading', { level: 4 })).toBeNull();
    expect(block.getByRole('link', { name: 'Open Google rank' })).toBeTruthy();
    expect((await answer(AI)).queryByRole('heading', { level: 4 })).toBeNull();
    expect(
      (await answer(SITE)).getByRole('heading', { name: 'Title is too long' })
    ).toBeTruthy();
  });

  it('marks the step done, and takes it back in place', async () => {
    show();
    const block = await answer(AI);
    servePlan({
      next: [ITEMS.pageTwo, ITEMS.fixSite],
      more: [ITEMS.answer],
      done: [
        {
          id: 'd1',
          item: ITEMS.compare,
          metric: null,
          doneAt: '2026-12-28T12:00:00.000Z',
          before: null,
          now: null,
          unmeasured: null,
        },
      ],
    });
    const before = planReads();

    await press(`Done: ${COMPARE}`);

    expect(sent('POST', '/seo/plan/done')).toEqual([{ key: 'compare:buffer' }]);
    expect(planReads()).toBeGreaterThan(before);
    expect(block.getByRole('status').textContent).toBe(
      `Marked done: ${COMPARE}`
    );
    expect(document.activeElement).toBe(
      block.getByRole('heading', { level: 3, name: 'Your next step' })
    );
    expect(
      block.getByRole('heading', {
        name: 'Answer "schedule posts from ChatGPT"',
      })
    ).toBeTruthy();

    await press(`Undo: ${COMPARE}`);

    expect(undone()).toEqual(['/seo/plan/done/d1']);
  });

  it('says why a step could not be marked done', async () => {
    state.done = () =>
      reply({ message: 'This is no longer in your plan.' }, 404);
    show();
    await answer(AI);

    await press(`Done: ${COMPARE}`);

    expect(screen.getByText('This is no longer in your plan.')).toBeTruthy();
    expect(screen.queryByText(`Marked done: ${COMPARE}`)).toBeNull();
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
  const openAll = async () => {
    await answer(AI);
    await answer(GOOGLE);
    await answer(SITE);
  };

  it('puts one step in each answer, with its evidence', async () => {
    show();

    expect(
      (await answer(AI)).getByText(
        'AI named Buffer in 5 of 6 answers and Acme in 0.'
      )
    ).toBeTruthy();
    expect(
      (await answer(GOOGLE)).getByText(
        `Google, United Kingdom (English): 1,300 searches a month, and acme.com was at position 24 when listed ${day(
          '2026-12-22T09:00:00.000Z'
        )}.`
      )
    ).toBeTruthy();
    expect(
      (await answer(SITE)).getByText(
        `Found on 8 pages of acme.com in your site check of ${day(
          '2026-12-20T06:00:00.000Z'
        )}. Keep it to about 60 characters so search results can show all of it.`
      )
    ).toBeTruthy();
    // no page writer exists, and no effect is invented
    expect(document.body.textContent).not.toMatch(/draft|\+\d+ visits/i);
  });

  it('starts each action on something Post0 has', async () => {
    show();
    await openAll();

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
    await openAll();
    await openDetail();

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

  it('does not ask to load numbers that a load found none of', async () => {
    servePlan({
      next: [
        { kind: 'load_website', key: 'load_website', source: 'google' },
        { kind: 'start_ranks', key: 'start_ranks', source: 'google' },
      ],
      more: [],
      verdicts: answers({
        google: {
          kind: 'not_yet',
          market: 'gb',
          searches: 0,
          date: '2026-12-22T09:00:00.000Z',
        },
      }),
    });
    show();

    const block = await answer(GOOGLE);
    await openDetail();

    expect(
      block.getByRole('heading', { name: 'Track your Google rank' })
    ).toBeTruthy();
    expect(
      screen.queryByRole('heading', {
        name: 'See the searches your website shows up for',
      })
    ).toBeNull();
  });

  it('asks for a first AI check where there is none', async () => {
    servePlan({
      next: [
        { kind: 'start_ai', checkId: null, key: 'start_ai', source: 'ai' },
      ],
      more: [],
      verdicts: answers({ ai: { kind: 'unchecked' } }),
    });
    show();
    await answer(AI);
    await openDetail();

    expect(link('Check AI search: Check what AI says about your brand')).toBe(
      '/seo?tab=ai'
    );
    expect(screen.queryByRole('region', { name: 'More ideas' })).toBeNull();
  });

  it('keeps the other ideas with the tools and numbers', async () => {
    show();
    await region(AI);
    expect(screen.queryByRole('region', { name: 'More ideas' })).toBeNull();

    await openDetail();
    const more = within(await region('More ideas'));

    expect(more.getByText('Answer "schedule posts from ChatGPT"')).toBeTruthy();
    expect(
      more.getByText('For this question, AI named Buffer, Later and not Acme.')
    ).toBeTruthy();
    expect(
      more.getByText(
        `Google, United Kingdom (English): acme.com was at position 8 and was not in the top 30 when checked ${day(
          '2026-12-22T07:00:00.000Z'
        )}.`
      )
    ).toBeTruthy();
    // the steps in the three answers are not listed twice
    expect(more.queryByText(COMPARE)).toBeNull();
    expect(more.queryByText(PAGE_TWO)).toBeNull();
  });

  it('writes a post where videos are off', async () => {
    api.createEnabled = false;
    show();
    await answer(AI);
    await answer(GOOGLE);

    await press('Write a post: Write a post that compares Acme and Buffer');
    expect(api.compose).toHaveBeenLastCalledWith([
      { content: 'Acme or Buffer?' },
    ]);
    await press(`Write a post: ${PAGE_TWO}`);
    expect(api.compose).toHaveBeenLastCalledWith([
      { content: 'schedule reels free' },
    ]);
  });

  // the button that was pressed leaves with its row
  it('moves focus to the other ideas after Done there', async () => {
    const name = 'Answer "schedule posts from ChatGPT"';
    show();
    await openDetail();
    const more = within(await region('More ideas'));
    servePlan({ more: [ITEMS.rankFell] });

    await press(`Done: ${name}`);

    expect(more.queryByRole('button', { name: `Done: ${name}` })).toBeNull();
    expect(document.activeElement).toBe(
      more.getByRole('heading', { level: 2, name: 'More ideas' })
    );
    expect(more.getByRole('status').textContent).toBe(`Marked done: ${name}`);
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
    await openDetail();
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
    await openDetail();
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
    await openDetail();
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
    await openDetail();
    await region('Your numbers');

    expect(screen.queryByRole('region', { name: RESULTS })).toBeNull();
  });

  it('says when an answer has no step left', async () => {
    servePlan({ next: [], more: [] });
    show();

    for (const [question, name, href] of [
      [AI, 'Open AI search', '/seo?tab=ai'],
      [GOOGLE, 'Open Google rank', '/seo?tab=ranks'],
      [SITE, 'Open Site check', '/seo?tab=site'],
    ]) {
      const block = await answer(question);
      expect(block.getByText('Nothing to do here right now.')).toBeTruthy();
      expect(block.getByRole('link', { name }).getAttribute('href')).toBe(href);
    }
  });

  it('keeps the numbers when the plan cannot be read', async () => {
    state.plan = () => reply({}, 500);
    show();

    expect(await screen.findByText('Could not load your plan.')).toBeTruthy();
    await openDetail();
    expect(await region('Your numbers')).toBeTruthy();
  });
});

describe('your numbers', () => {
  it('says each of the four in a line', async () => {
    show();
    await openDetail();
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
    await openDetail();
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
    const toggle = await screen.findByRole('button', {
      name: 'See all tools and numbers',
    });
    const website_ = () =>
      screen.queryByRole('region', { name: 'Your website on Google' });

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(website_()).toBeNull();

    await press('See all tools and numbers');
    expect(website_()).toBeTruthy();
    expect(screen.getByText('300 of 300 credits left this month')).toBeTruthy();

    await press('Hide all tools and numbers');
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
    await answer(GOOGLE);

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
