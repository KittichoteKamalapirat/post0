import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Seo } from './seo';
import type { SeoKeywordLookup, SeoLookups, SeoRankLookup } from './seo.types';

const api = vi.hoisted(() => ({ request: vi.fn() }));
const nav = vi.hoisted(() => {
  let search = '';
  const history: string[] = [];
  const listeners = new Set<() => void>();
  const show = (next: string) => {
    search = next;
    listeners.forEach((listener) => listener());
  };
  return {
    get: () => search,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    open: (url: string) => show(url.split('?')[1] ?? ''),
    push: (url: string) => {
      history.push(search);
      show(url.split('?')[1] ?? '');
    },
    back: () => show(history.pop() ?? ''),
  };
});

vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => api.request,
}));
// the composer is not what these tests are about, and is a large tree to load
vi.mock(
  '@post0/frontend/components/launches/helpers/use.open.composer',
  () => ({ useOpenComposer: () => vi.fn() })
);
vi.mock('next/navigation', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useRouter: () => ({ push: nav.push }),
    useSearchParams: () =>
      new URLSearchParams(useSyncExternalStore(nav.subscribe, nav.get)),
  };
});
// the real translator over the real English file, so plurals and escaping
// behave as they do in the app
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

const lookups = (patch: Partial<SeoLookups> = {}): SeoLookups => ({
  credits: { left: 290, limit: 300, monthly: true },
  prices: { keywords: 5, ranks: 1 },
  markets: [
    { id: 'us', label: 'United States (English)' },
    { id: 'th', label: 'Thailand (Thai)' },
  ],
  lookups: [],
  ...patch,
});

const keywords: SeoKeywordLookup = {
  id: 'k1',
  kind: 'keywords',
  status: 'done',
  createdAt: '2026-12-26T06:00:00.000Z',
  credits: 5,
  error: null,
  input: { keyword: 'meal & prep', market: 'us' },
  result: [
    {
      keyword: 'meal prep',
      volume: 1500,
      difficulty: 29,
      intent: 'informational',
      cpc: 1.5,
    },
    {
      keyword: 'meal prep app',
      volume: 320,
      difficulty: 30,
      intent: 'commercial',
      cpc: 0,
    },
    {
      keyword: 'buy meal prep box',
      volume: 90,
      difficulty: 50,
      intent: 'transactional',
      cpc: null,
    },
    {
      keyword: 'prepped',
      volume: 10,
      difficulty: null,
      intent: null,
      cpc: null,
    },
  ],
};

const ranks: SeoRankLookup = {
  id: 'r1',
  kind: 'ranks',
  status: 'done',
  createdAt: '2026-12-26T06:00:00.000Z',
  credits: 3,
  error: null,
  input: {
    domain: 'acme.com',
    keywords: ['post scheduler', 'bad link', 'calendar', 'poster'],
    market: 'th',
  },
  result: [
    {
      keyword: 'post scheduler',
      status: 'ranked',
      position: 4,
      url: 'https://acme.com/scheduler',
      title: 'Acme <b>Scheduler</b>',
      top: [
        { domain: 'first.com', title: 'First' },
        { domain: 'second.com', title: null },
        { domain: 'third.com', title: 'Third' },
      ],
    },
    {
      keyword: 'bad link',
      status: 'ranked',
      position: 12,
      url: 'javascript:alert(1)',
      title: 'Trap',
      top: [],
    },
    { keyword: 'calendar', status: 'not_ranked', top: [] },
    { keyword: 'poster', status: 'failed' },
  ],
};

const reply = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

let state: {
  keywords: SeoLookups;
  ranks: SeoLookups;
  stored: Record<string, SeoKeywordLookup | SeoRankLookup>;
  start: () => Promise<unknown>;
};

const posted = (path: string) =>
  api.request.mock.calls
    .filter(([p, options]) => p === path && options?.method === 'POST')
    .map(([, options]) => JSON.parse(options.body));
const loads = (path: string) =>
  api.request.mock.calls.filter(
    ([p, options]) => p === path && !options?.method
  ).length;

beforeEach(() => {
  nav.open('/seo');
  state = {
    keywords: lookups(),
    ranks: lookups(),
    stored: { k1: keywords, r1: ranks },
    start: () => reply({ id: 'k1' }, 201),
  };
  api.request.mockReset();
  api.request.mockImplementation((path: string, options: RequestInit = {}) => {
    if (options.method === 'POST') {
      return state.start();
    }
    if (path === '/seo/checks') {
      return reply({
        credits: { left: 290, limit: 300, monthly: true },
        cost: { answer: 1 },
        engines: [{ id: 'chatgpt', label: 'ChatGPT' }],
        checks: [],
      });
    }
    if (path === '/seo/lookups?kind=keywords') {
      return reply(state.keywords);
    }
    if (path === '/seo/lookups?kind=ranks') {
      return reply(state.ranks);
    }
    const found = state.stored[path.replace('/seo/lookups/', '')];
    return found ? reply(found) : reply({}, 404);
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

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));
const value = (label: string) =>
  (screen.getByLabelText(label) as HTMLInputElement).value;
const disabled = (name: string) =>
  (screen.getByRole('button', { name }) as HTMLButtonElement).disabled;

// a start that answers when the test says so
const held = () => {
  let finish!: () => void;
  state.start = () =>
    new Promise(
      (resolve) => (finish = () => resolve(reply({ id: 'k1' }, 201)))
    );
  return () => act(async () => finish());
};
const past = {
  id: 'k0',
  status: 'done' as const,
  createdAt: '2026-12-25T06:00:00.000Z',
  credits: 5,
  input: { keyword: 'older', market: 'us' as const },
  delivered: 4,
  ranked: 0,
};

const openKeywords = async () => {
  nav.open('/seo?tab=keywords');
  show();
  await screen.findByRole('button', { name: 'Find keywords' });
};
const openRanks = async () => {
  nav.open('/seo?tab=ranks');
  show();
  await screen.findByRole('button', { name: 'Check rank' });
};

it('keeps the tab in the address and what was typed on the way', async () => {
  show();
  const tab = (name: string) =>
    screen.getByRole('button', { name }).getAttribute('aria-pressed');
  await screen.findByRole('button', { name: 'Fill in' });
  press('Fill it in myself');
  expect(tab('AI search')).toBe('true');
  type('Brand name', 'Acme');

  press('Keyword ideas');
  expect(nav.get()).toBe('tab=keywords');
  await screen.findByRole('button', { name: 'Find keywords' });
  expect(tab('Keyword ideas')).toBe('true');
  type('A word or short phrase', 'meal prep');

  press('Google rank');
  expect(nav.get()).toBe('tab=ranks');
  await screen.findByRole('button', { name: 'Check rank' });
  type('Website', 'acme.com');

  act(() => nav.back());
  expect(value('A word or short phrase')).toBe('meal prep');
  act(() => nav.back());
  expect(value('Brand name')).toBe('Acme');
  press('Google rank');
  expect(value('Website')).toBe('acme.com');
});

it('asks for a seed before spending anything', async () => {
  await openKeywords();
  expect(screen.getByText('5 credits')).toBeTruthy();
  expect(screen.getByText('290 of 300 credits left this month')).toBeTruthy();

  type('A word or short phrase', ' a ');
  press('Find keywords');

  expect(screen.getByText('Write 2 to 80 characters.')).toBeTruthy();
  expect(posted('/seo/keywords')).toEqual([]);
});

it('searches and shows the keywords with what each number means', async () => {
  await openKeywords();
  type('A word or short phrase', 'meal & prep');
  fireEvent.change(screen.getByLabelText('Country and language'), {
    target: { value: 'th' },
  });
  const before = loads('/seo/lookups?kind=keywords');

  press('Find keywords');

  expect(
    await screen.findByRole('heading', { name: 'Keywords for meal & prep' })
  ).toBeTruthy();
  expect(posted('/seo/keywords')).toEqual([
    { keyword: 'meal & prep', market: 'th' },
  ]);
  expect(nav.get()).toBe('tab=keywords&lookup=k1');
  // credits and past searches are read again
  expect(loads('/seo/lookups?kind=keywords')).toBeGreaterThan(before);
  const row = (keyword: string) =>
    within(screen.getByRole('rowheader', { name: keyword }).closest('tr')!)
      .getAllByRole('cell')
      .map((cell) => cell.querySelector('span:last-child')!.textContent);
  expect(row('meal prep')).toEqual(['1,500', '29 Easy', 'Learn', '$1.50']);
  expect(row('meal prep app')).toEqual([
    '320',
    '30 Medium',
    'Compare',
    '$0.00',
  ]);
  expect(row('buy meal prep box')).toEqual(['90', '50 Hard', 'Buy', 'No data']);
  expect(row('prepped')).toEqual(['10', 'No data', 'No data', 'No data']);
});

it('says a search that found nothing cost nothing', async () => {
  state.stored.k1 = {
    ...keywords,
    status: 'failed',
    credits: 0,
    error:
      'We found no keywords with search numbers for this word. You were not charged. Try a shorter or broader word.',
    result: null,
  };
  await openKeywords();
  type('A word or short phrase', 'zzzz');

  press('Find keywords');

  expect(
    await screen.findByText(/You were not charged\. Try a shorter/)
  ).toBeTruthy();
  expect(screen.queryByRole('table')).toBeNull();
  expect(screen.queryByText(/credits used/)).toBeNull();
});

it('reopens a past search without searching again', async () => {
  state.keywords = lookups({
    lookups: [
      {
        id: 'k1',
        status: 'done',
        createdAt: '2026-12-26T06:00:00.000Z',
        credits: 5,
        input: { keyword: 'meal & prep', market: 'us' },
        delivered: 4,
        ranked: 0,
      },
      {
        id: 'k2',
        status: 'failed',
        createdAt: '2026-12-25T06:00:00.000Z',
        credits: 0,
        input: { keyword: 'zzzz', market: 'th' },
        delivered: 0,
        ranked: 0,
      },
    ],
  });
  await openKeywords();
  expect(screen.getByText('4 keywords')).toBeTruthy();
  expect(screen.getByText('No results')).toBeTruthy();

  press('View the search for meal & prep');

  expect(await screen.findByRole('table')).toBeTruthy();
  expect(posted('/seo/keywords')).toEqual([]);
  press('All searches');
  expect(nav.get()).toBe('tab=keywords');
});

it('opens a stored result straight from the address', async () => {
  nav.open('/seo?tab=ranks&lookup=r1');
  show();

  expect(await screen.findByRole('heading', { name: 'acme.com' })).toBeTruthy();
});

it.each(['/seo?tab=keywords&lookup=gone', '/seo?tab=keywords&lookup=r1'])(
  'finds nothing at %s',
  async (url) => {
    nav.open(url);
    show();

    expect(await screen.findByText('We could not find this.')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  }
);

it('waits for a run that is still going', async () => {
  vi.useFakeTimers();
  state.stored.k1 = { ...keywords, status: 'running', result: null };
  nav.open('/seo?tab=keywords&lookup=k1');
  show();
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(
    screen.getByText('Still working on this. This page updates by itself.')
  ).toBeTruthy();

  state.stored.k1 = keywords;
  await act(() => vi.advanceTimersByTimeAsync(5000));

  expect(screen.getByRole('table')).toBeTruthy();
});

it('will not spend credits that are not there', async () => {
  state.keywords = lookups({
    credits: { left: 4, limit: 30, monthly: false },
  });
  await openKeywords();

  expect(screen.getByText('This needs 5 credits and you have 4.')).toBeTruthy();
  expect(disabled('Find keywords')).toBe(true);
});

it.each([
  [
    429,
    'A keyword search is already running. Wait for it to finish.',
    'A keyword search is already running. Wait for it to finish.',
  ],
  [409, 'Not enough credits', 'You do not have enough credits for this.'],
  [
    503,
    'This cannot be run right now',
    'This is not available right now. Please try again later.',
  ],
  [
    504,
    'Gateway Timeout',
    'Something went wrong. Look at your past results before you try again.',
  ],
])('explains a %i and reads the list again', async (status, message, shown) => {
  state.start = () => reply({ message }, status);
  await openKeywords();
  type('A word or short phrase', 'meal prep');
  const before = loads('/seo/lookups?kind=keywords');

  press('Find keywords');

  expect(await screen.findByText(shown)).toBeTruthy();
  expect(loads('/seo/lookups?kind=keywords')).toBeGreaterThan(before);
  expect(value('A word or short phrase')).toBe('meal prep');
});

it('leaves a customer who changed tab where they are', async () => {
  const finish = held();
  await openKeywords();
  type('A word or short phrase', 'meal prep');
  press('Find keywords');
  press('Google rank');
  await screen.findByRole('button', { name: 'Check rank' });

  await finish();

  expect(nav.get()).toBe('tab=ranks');
});

it('only reads the list again when a past result was opened meanwhile', async () => {
  const finish = held();
  state.keywords = lookups({ lookups: [past] });
  state.stored.k0 = { ...keywords, id: 'k0' };
  await openKeywords();
  type('A word or short phrase', 'meal prep');
  press('Find keywords');
  press('View the search for older');
  await screen.findByRole('table');
  const before = loads('/seo/lookups?kind=keywords');

  await finish();

  expect(nav.get()).toBe('tab=keywords&lookup=k0');
  expect(loads('/seo/lookups?kind=keywords')).toBeGreaterThan(before);
});

it('sends the customer to past results when the connection drops', async () => {
  state.start = () => Promise.reject(new TypeError('Failed to fetch'));
  await openKeywords();
  type('A word or short phrase', 'meal prep');
  const before = loads('/seo/lookups?kind=keywords');

  press('Find keywords');

  // the server may carry on and charge, so it must not invite a second run
  expect(
    await screen.findByText(
      'Something went wrong. Look at your past results before you try again.'
    )
  ).toBeTruthy();
  expect(loads('/seo/lookups?kind=keywords')).toBeGreaterThan(before);
});

it('keeps reading the list while a run in it is still going', async () => {
  vi.useFakeTimers();
  const row = {
    ...past,
    input: {
      domain: 'acme.com',
      keywords: ['calendar'],
      market: 'us' as const,
    },
  };
  state.ranks = lookups({
    lookups: [{ ...row, status: 'running', delivered: 0 }],
  });
  nav.open('/seo?tab=ranks');
  show();
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(screen.getByText('Running')).toBeTruthy();

  state.ranks = lookups({ lookups: [{ ...row, delivered: 1, ranked: 1 }] });
  await act(() => vi.advanceTimersByTimeAsync(5000));

  expect(screen.getByText('1 of 1 keyword in the top 30')).toBeTruthy();
  const settled = loads('/seo/lookups?kind=ranks');
  await act(() => vi.advanceTimersByTimeAsync(20000));
  expect(loads('/seo/lookups?kind=ranks')).toBe(settled);
});

it('shows a market that is no longer offered by its code', async () => {
  const market = 'xx' as never;
  state.keywords = lookups({
    lookups: [{ ...past, input: { keyword: 'older', market } }],
  });
  state.stored.k0 = {
    ...keywords,
    id: 'k0',
    input: { keyword: 'older', market },
  };
  state.stored.r1 = { ...ranks, input: { ...ranks.input, market } };
  await openKeywords();
  expect(screen.getByText(/2026 · xx$/)).toBeTruthy();

  press('View the search for older');
  expect(await screen.findByText(/^xx · /)).toBeTruthy();

  act(() => nav.open('/seo?tab=ranks&lookup=r1'));
  expect(await screen.findByText(/^xx · .*4 keywords/)).toBeTruthy();
});

it('writes an id into the address safely', async () => {
  state.keywords = lookups({ lookups: [{ ...past, id: 'a&b' }] });
  state.stored['a%26b'] = { ...keywords, id: 'a&b' };
  await openKeywords();

  press('View the search for older');

  expect(nav.get()).toBe('tab=keywords&lookup=a%26b');
  expect(await screen.findByRole('table')).toBeTruthy();
});

it('says when results it could not read may hide the site', async () => {
  state.stored.r1 = {
    ...ranks,
    result: [
      {
        keyword: 'calendar',
        status: 'not_ranked',
        unread: 2,
        top: [
          { domain: null, title: 'Mystery' },
          { domain: 'second.com', title: 'Second' },
        ],
      },
      { keyword: 'poster', status: 'not_ranked', unread: 1, top: [] },
    ],
  };
  nav.open('/seo?tab=ranks&lookup=r1');
  show();
  const block = async (keyword: string) =>
    within(
      (await screen.findByRole('heading', { name: keyword })).closest('div')!
        .parentElement!
    );

  const first = await block('calendar');
  expect(first.getByText('Not found in the top 30')).toBeTruthy();
  expect(
    first.getByText('We could not read 2 results, so this may be wrong.')
  ).toBeTruthy();
  expect(
    first.getAllByRole('listitem').map((item) => item.textContent)
  ).toEqual(['1Site we could not read Mystery', '2second.com Second']);
  expect(
    (await block('poster')).getByText(
      'We could not read 1 result, so this may be wrong.'
    )
  ).toBeTruthy();
  expect(screen.queryByText('Not in the top 30')).toBeNull();
});

it('counts the price from the keywords written', async () => {
  await openRanks();
  expect(screen.getByText('Add a keyword to see the cost.')).toBeTruthy();

  type('Keyword 1', 'post scheduler');
  expect(screen.getByText('1 credit')).toBeTruthy();
  press('Add a keyword');
  expect(screen.getByText('1 credit')).toBeTruthy();
  type('Keyword 2', 'calendar');
  expect(screen.getByText('2 credits')).toBeTruthy();
  press('Remove keyword 1');
  expect(screen.getByText('1 credit')).toBeTruthy();
  expect(value('Keyword 1')).toBe('calendar');

  for (let i = 1; i < 10; i++) {
    press('Add a keyword');
  }
  expect(screen.getByLabelText('Keyword 10')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Add a keyword' })).toBeNull();
});

it('says what is wrong with a rank check and sends nothing', async () => {
  await openRanks();

  press('Check rank');
  expect(screen.getByText('Write a website like example.com.')).toBeTruthy();
  expect(screen.getByText('Write at least one keyword.')).toBeTruthy();

  type('Website', 'acme.com');
  type('Keyword 1', 'site:acme.com');
  expect(
    screen.getByText('Leave out search operators such as site: or intitle:.')
  ).toBeTruthy();
  type('Keyword 1', 'calendar');
  press('Add a keyword');
  type('Keyword 2', 'Calendar');
  expect(
    screen.getByText(
      'Each keyword needs 2 to 80 characters, and no two can be the same.'
    )
  ).toBeTruthy();
  press('Check rank');
  expect(posted('/seo/ranks')).toEqual([]);
});

it('checks the written keywords and shows where the site is', async () => {
  state.start = () => reply({ id: 'r1' }, 201);
  await openRanks();
  type('Website', 'https://www.acme.com/pricing');
  type('Keyword 1', ' post scheduler ');
  press('Add a keyword');
  press('Add a keyword');
  type('Keyword 3', 'calendar');

  press('Check rank');

  expect(await screen.findByRole('heading', { name: 'acme.com' })).toBeTruthy();
  expect(posted('/seo/ranks')).toEqual([
    {
      domain: 'https://www.acme.com/pricing',
      keywords: ['post scheduler', 'calendar'],
      market: 'us',
    },
  ]);
  const block = (keyword: string) =>
    within(
      screen.getByRole('heading', { name: keyword }).closest('div')!
        .parentElement!
    );
  const first = block('post scheduler');
  expect(first.getByText('Position 4')).toBeTruthy();
  const link = first.getByRole('link', { name: 'Acme <b>Scheduler</b>' });
  expect(link.getAttribute('href')).toBe('https://acme.com/scheduler');
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel')).toBe('noopener noreferrer nofollow');
  expect(
    first.getAllByRole('listitem').map((item) => item.textContent)
  ).toEqual(['1first.com First', '2second.com ', '3third.com Third']);
  expect(block('bad link').getByText('Position 12')).toBeTruthy();
  expect(block('bad link').queryByRole('link')).toBeNull();
  expect(block('calendar').getByText('Not in the top 30')).toBeTruthy();
  expect(
    block('calendar').getByText('Google showed no ordinary results.')
  ).toBeTruthy();
  expect(
    block('poster').getByText('Could not check, not charged')
  ).toBeTruthy();
  expect(block('poster').queryByText('First 3 on Google')).toBeNull();
  expect(
    screen.getByText(/Thailand \(Thai\).*4 keywords.*3 credits used/)
  ).toBeTruthy();
});

it('sums up past rank checks', async () => {
  const past = {
    id: 'r1',
    createdAt: '2026-12-26T06:00:00.000Z',
    credits: 1,
    input: {
      domain: 'acme.com',
      keywords: ['calendar', 'poster'],
      market: 'us' as const,
    },
  };
  state.ranks = lookups({
    lookups: [
      { ...past, status: 'done', delivered: 2, ranked: 1 },
      { ...past, id: 'r2', status: 'failed', delivered: 0, ranked: 0 },
      { ...past, id: 'r3', status: 'running', delivered: 0, ranked: 0 },
    ],
  });
  await openRanks();

  expect(screen.getByText('1 of 2 keywords in the top 30')).toBeTruthy();
  expect(screen.getByText('Failed')).toBeTruthy();
  expect(screen.getByText('Running')).toBeTruthy();
});

it('offers to try again when a tab cannot load', async () => {
  api.request.mockImplementationOnce(() => reply({}, 500));
  nav.open('/seo?tab=ranks');
  show();

  expect(await screen.findByText('Could not load Google rank.')).toBeTruthy();
  press('Try again');

  expect(
    await screen.findByRole('button', { name: 'Check rank' })
  ).toBeTruthy();
});
