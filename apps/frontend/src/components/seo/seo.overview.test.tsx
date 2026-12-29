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
  SeoTrends,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { Seo } from './seo';

const api = vi.hoisted(() => ({ request: vi.fn() }));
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
  () => ({ useOpenComposer: () => vi.fn() })
);
vi.mock('@post0/react/helpers/variable.context', () => ({
  useVariables: () => ({ createEnabled: true }),
}));
vi.mock('@post0/react/helpers/delete.dialog', () => ({
  deleteDialog: vi.fn(),
}));
vi.mock('@post0/frontend/components/layout/new-modal', () => ({
  useDecisionModal: () => ({ open: vi.fn() }),
  useModals: () => ({ openModal: vi.fn() }),
}));
vi.mock('@post0/frontend/components/layout/user.context', () => ({
  useUser: () => ({ role: 'ADMIN' }),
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
const PRICES = { load: 2, history: 17 };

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
};

const sent = (method: string, to = '/seo/overview/site') =>
  api.request.mock.calls
    .filter(([path, options]) => path === to && options?.method === method)
    .map(([, options]) => JSON.parse(options.body));
const sentHistory = () => sent('POST', '/seo/overview/site/history');
const reads = () =>
  api.request.mock.calls.filter(([path]) => path === '/seo/overview').length;

const serve = (trends: SeoTrends) => {
  state.trends = () => reply(trends);
};

beforeEach(() => {
  vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
  nav.push('/seo');
  state = {
    trends: () => reply(full()),
    load: () => reply({ id: 'l1' }, 201),
    weekly: () => reply({ weekly: true }),
  };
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

const card = (name: string) => screen.findByRole('region', { name });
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
    await press('Load my numbers for 2 credits');

    expect(sent('POST')).toEqual([{ domain: 'acme.com', market: 'de' }]);
    expect(reads()).toBeGreaterThan(before);
  });

  it('asks for a website it can read', async () => {
    serve(nothing());
    nav.push('/seo?tab=overview');
    show();
    await card('Your website on Google');

    type('Website', 'not a website');
    await press('Load my numbers for 2 credits');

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
    await press('Load my numbers for 2 credits');

    expect(
      screen.getByText(
        'We found no Google search numbers for this website yet. You were not charged.'
      )
    ).toBeTruthy();
  });

  it('shows on each button what the server says it costs', async () => {
    show();
    await card('Your website on Google');

    await press('Update now for 2 credits');
    expect(sent('POST')).toEqual([{ domain: 'acme.com', market: 'gb' }]);

    await press('Show the past 12 months for 17 credits');
    expect(sentHistory()).toEqual([{ domain: 'acme.com', market: 'gb' }]);

    await press('Change website');
    type('Website', 'other.com');
    expect(
      screen.queryByRole('button', { name: /past 12 months/ })
    ).toBeNull();
    await press('Load my numbers for 2 credits');

    expect(sent('POST')[1]).toEqual({ domain: 'other.com', market: 'gb' });
  });

  it('offers no history once the past 12 months are there', async () => {
    serve(full({ website: website({ prices: { load: 2, history: null } }) }));
    show();
    const site = within(await card('Your website on Google'));

    expect(
      site.getByRole('button', { name: 'Update now for 2 credits' })
    ).toBeTruthy();
    expect(site.queryByRole('button', { name: /past 12 months/ })).toBeNull();
  });

  it('says why the history could not be loaded', async () => {
    state.load = () =>
      reply(
        { message: 'You already have the past 12 months. Nothing was charged.' },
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

    expect(disabled('Update now for 2 credits')).toBe(true);
    expect(disabled('Show the past 12 months for 17 credits')).toBe(true);
    expect(site.getByText('This needs 2 credits and you have 1.')).toBeTruthy();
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
    expect(site.getByText('Uses 2 credits a week')).toBeTruthy();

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
    const site = within(await card('Your website on Google'));

    expect(
      site.getByText(
        'The last weekly update did not run: not enough credits. We try again in a week.'
      )
    ).toBeTruthy();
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
    const site = within(await card('Your website on Google'));

    expect(
      site.getByText(
        `Last update on ${day('2026-12-22T09:00:00.000Z')} ${words}. We try again on ${day('2026-12-29T09:00:00.000Z')}.`
      )
    ).toBeTruthy();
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
