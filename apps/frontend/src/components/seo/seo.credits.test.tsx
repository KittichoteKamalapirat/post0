import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { useEffect } from 'react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ModalManagerInner, useModals } from '../layout/new-modal';
import { Seo } from './seo';
import { seoDate } from './seo.lookups';
import type { SeoOverview } from './seo.types';

const api = vi.hoisted(() => ({ request: vi.fn() }));
const account = vi.hoisted(() => ({
  role: 'SUPERADMIN',
  post0Guest: false,
  seoEnabled: true,
}));
const nav = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = {
    search: '',
    replaced: [] as string[],
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    go: (url: string) => {
      state.search = url.split('?')[1] ?? '';
      listeners.forEach((listener) => listener());
    },
    replace: (url: string) => {
      state.replaced.push(url);
      state.go(url);
    },
  };
  return state;
});

vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => api.request,
}));
vi.mock('@post0/helpers/utils/timer', () => ({
  timer: () => Promise.resolve(),
}));
vi.mock('@post0/frontend/components/layout/user.context', () => ({
  useUser: () => account,
}));
vi.mock(
  '@post0/frontend/components/launches/helpers/use.open.composer',
  () => ({ useOpenComposer: () => vi.fn() })
);
vi.mock('next/navigation', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useRouter: () => ({ push: nav.go, replace: nav.replace }),
    useSearchParams: () =>
      new URLSearchParams(
        useSyncExternalStore(nav.subscribe, () => nav.search)
      ),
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

const packs = {
  packs: [
    { id: 'seo_small', credits: 500, price: 9 },
    { id: 'seo_large', credits: 2000, price: 29 },
  ],
  purchases: [
    {
      id: 'p1',
      credits: 500,
      removedCredits: 0,
      amount: 963,
      currency: 'usd',
      status: 'paid',
      createdAt: '2026-12-20T06:00:00.000Z',
    },
    {
      id: 'p2',
      credits: 2000,
      removedCredits: 2000,
      amount: 2900,
      currency: 'usd',
      status: 'refunded',
      createdAt: '2026-12-10T06:00:00.000Z',
    },
    {
      id: 'p3',
      credits: 1500,
      removedCredits: 750,
      amount: 2000,
      currency: 'usd',
      status: 'partly_refunded',
      createdAt: '2026-12-05T06:00:00.000Z',
    },
  ],
};

const reply = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

let state: {
  credits: SeoOverview['credits'];
  checkout: () => Promise<unknown>;
  confirm: () => Promise<unknown>;
};

const posted = (path: string) =>
  api.request.mock.calls
    .filter(([p, options]) => p === path && options?.method === 'POST')
    .map(([, options]) => JSON.parse(options.body));
const loads = (path: string) =>
  api.request.mock.calls.filter(
    ([p, options]) => p === path && !options?.method
  ).length;

const assign = vi.fn();

beforeEach(() => {
  nav.search = 'tab=ai';
  nav.replaced = [];
  account.role = 'SUPERADMIN';
  account.post0Guest = false;
  state = {
    credits: {
      left: 517,
      limit: 30,
      monthly: true,
      extra: 500,
      canBuy: true,
    },
    checkout: () => reply({ url: 'https://checkout.stripe.test/c/pay/cs_1' }),
    confirm: () => reply({ paid: true, added: true }),
  };
  assign.mockReset();
  vi.stubGlobal('location', { ...window.location, assign });
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  api.request.mockReset();
  api.request.mockImplementation((path: string, options: RequestInit = {}) => {
    if (path === '/seo/credits/checkout') {
      return state.checkout();
    }
    if (path === '/seo/credits/confirm') {
      return state.confirm();
    }
    if (path === '/seo/credits') {
      return reply(packs);
    }
    if (path === '/seo/checks' && !options.method) {
      return reply({
        credits: state.credits,
        cost: { answer: 1 },
        engines: [{ id: 'chatgpt', label: 'ChatGPT' }],
        checks: [],
        tracker: null,
      });
    }
    return reply({}, 404);
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// the modal store is global, so a dialog left open by one test would show up
// in the next one
const CloseLeftoverModals = (): null => {
  const { closeAll } = useModals();
  useEffect(() => {
    closeAll();
  }, [closeAll]);
  return null;
};

const show = () =>
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <CloseLeftoverModals />
      <ModalManagerInner />
      <Seo />
    </SWRConfig>
  );

const getMore = () => screen.findByRole('button', { name: 'Get more credits' });
const openDialog = async () => {
  fireEvent.click(await getMore());
  await screen.findByRole('button', { name: 'Buy 500 credits for $9.00' });
};

it.each([
  [{ left: 517, monthly: true }, '17 of 30 monthly credits left · 500 extra'],
  [{ left: 500, monthly: true }, '0 of 30 monthly credits left · 500 extra'],
  [{ left: 517, monthly: false }, '17 of 30 free credits left · 500 extra'],
  [{ left: 17, monthly: true, extra: 0 }, '17 of 30 credits left this month'],
])(
  'shows what is left of the plan apart from what was bought (%o)',
  async (patch, line) => {
    state.credits = { ...state.credits, ...patch };
    show();
    expect(await screen.findByText(line)).toBeTruthy();
  }
);

it.each([
  ['packs are switched off', { canBuy: undefined }, {}],
  ['the person cannot manage billing', {}, { role: 'USER' }],
  ['the workspace is a guest one', {}, { post0Guest: true }],
])('offers no more credits when %s', async (_, credits, who) => {
  state.credits = { ...state.credits, ...credits };
  Object.assign(account, who);
  show();
  await screen.findByText(/monthly credits left/);
  expect(screen.queryByRole('button', { name: 'Get more credits' })).toBeNull();
});

it('lists the packs, what they do and what was bought before', async () => {
  account.role = 'ADMIN';
  show();
  await openDialog();

  expect(
    screen.getByText(
      'One-time payment. Extra credits do not expire and are used after your monthly credits.'
    )
  ).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Buy 2,000 credits for $29.00' })
  ).toBeTruthy();
  const history = within(
    screen.getByRole('region', { name: 'Past purchases' })
  );
  expect(history.getByText(seoDate(packs.purchases[0].createdAt))).toBeTruthy();
  expect(history.getByText('500 credits')).toBeTruthy();
  expect(history.getByText('$9.63')).toBeTruthy();
  expect(history.getByText('2,000 credits · Refunded')).toBeTruthy();
  expect(
    history.getByText('1,500 credits · Partly refunded, 750 removed')
  ).toBeTruthy();
});

it('says free credits to a workspace whose credits do not renew', async () => {
  state.credits = { ...state.credits, monthly: false };
  show();
  await openDialog();

  expect(
    screen.getByText(
      'One-time payment. Extra credits do not expire and are used after your free credits.'
    )
  ).toBeTruthy();
});

it('takes the buyer to the payment page of the pack picked', async () => {
  show();
  await openDialog();
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'Buy 2,000 credits for $29.00' })
    );
  });

  expect(posted('/seo/credits/checkout')).toEqual([{ pack: 'seo_large' }]);
  expect(assign).toHaveBeenCalledWith(
    'https://checkout.stripe.test/c/pay/cs_1'
  );
});

it('says so when the payment page does not open, and lets them try again', async () => {
  state.checkout = () => reply({}, 500);
  show();
  await openDialog();
  const buy = screen.getByRole('button', {
    name: 'Buy 500 credits for $9.00',
  });
  await act(async () => {
    fireEvent.click(buy);
  });

  expect(
    screen.getByText('Could not open the payment page. Please try again.')
  ).toBeTruthy();
  expect(buy).toHaveProperty('disabled', false);
  expect(assign).not.toHaveBeenCalled();
});

it('confirms a payment on the way back and reads the balance again', async () => {
  nav.search = 'pack=success&session=cs_test_1';
  show();

  expect(
    await screen.findByText(/^Thank you. Your extra credits were added./)
  ).toBeTruthy();
  expect(posted('/seo/credits/confirm')).toEqual([{ session: 'cs_test_1' }]);
  expect(loads('/seo/checks')).toBeGreaterThan(1);
});

it('asks again while the payment is not through yet', async () => {
  const answers = [
    () => reply({}, 503),
    () => reply({ paid: false, added: false }),
    () => reply({ paid: true, added: true }),
  ];
  state.confirm = () => answers.shift()!();
  nav.search = 'pack=success&session=cs_test_1';
  show();

  expect(
    await screen.findByText(/^Thank you. Your extra credits were added./)
  ).toBeTruthy();
  expect(posted('/seo/credits/confirm')).toHaveLength(3);
});

it('stops asking after a while and says the credits will follow', async () => {
  state.confirm = () => reply({ paid: false, added: false });
  nav.search = 'pack=success&session=cs_test_1';
  show();

  expect(
    await screen.findByText(/^Your payment is not confirmed yet./)
  ).toBeTruthy();
  expect(posted('/seo/credits/confirm')).toHaveLength(10);
});

it('does not say credits were added when the payment was refused', async () => {
  state.confirm = () => reply({ paid: true, added: false });
  nav.search = 'pack=success&session=cs_test_1';
  show();

  expect(
    await screen.findByText(
      'We got your payment but could not add the credits. Please contact support and we will fix it.'
    )
  ).toBeTruthy();
  expect(screen.queryByText(/^Thank you/)).toBeNull();
});

it.each([
  ['added', { paid: true, added: true }, /^Thank you/],
  ['refused', { paid: true, added: false }, /^We got your payment/],
])(
  'leaves the return address once the credits are %s, and says so still',
  async (_, answered, words) => {
    state.confirm = () => reply(answered);
    nav.search = 'pack=success&session=cs_test_1';
    show();

    await screen.findByText(words);
    await act(async () => {});
    expect(nav.replaced).toEqual(['/seo']);
    expect(screen.getByText(words)).toBeTruthy();
    expect(posted('/seo/credits/confirm')).toHaveLength(1);
  }
);

it('keeps the return address while the payment is not confirmed, so a refresh asks again', async () => {
  state.confirm = () => reply({ paid: false, added: false });
  nav.search = 'pack=success&session=cs_test_1';
  show();

  await screen.findByText(/^Your payment is not confirmed yet./);
  await act(async () => {});
  expect(nav.replaced).toEqual([]);
});

it('does not pull a buyer back from the tab they have moved to', async () => {
  let answer!: () => void;
  state.confirm = () =>
    new Promise(
      (resolve) => (answer = () => resolve(reply({ paid: true, added: true })))
    );
  nav.search = 'pack=success&session=cs_test_1';
  show();
  await screen.findByText('Adding your extra credits...');

  // the overview has no tabs, a link there leads on
  act(() => nav.go('/seo?tab=ranks'));
  await act(async () => answer());

  expect(nav.replaced).toEqual([]);
  expect(nav.search).toBe('tab=ranks');
  expect(screen.getByText(/^Thank you/)).toBeTruthy();
});

it('confirms nothing on an ordinary visit', async () => {
  show();
  await getMore();
  expect(posted('/seo/credits/confirm')).toEqual([]);
});
