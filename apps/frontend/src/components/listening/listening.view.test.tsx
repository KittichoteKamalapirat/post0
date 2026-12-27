import { useEffect } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ModalManagerInner, useModals } from '../layout/new-modal';
import { ListeningView } from './listening.view';
import type { Listener, ListenerMatch, ListenerRun } from './listening.types';

const api = vi.hoisted(() => ({
  request: vi.fn(),
  toast: vi.fn(),
  push: vi.fn(),
}));
// what the app knows about the person: their plan and whether there is a paywall
const app = vi.hoisted(() => ({
  ai: true,
  workspacePlan: undefined as string | undefined,
  paywallKey: undefined as string | undefined,
  createEnabled: false,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: api.push }),
}));
vi.mock('@post0/react/helpers/variable.context', () => ({
  useVariables: () => ({
    post0RevenueCatKey: app.paywallKey,
    createEnabled: app.createEnabled,
  }),
}));
vi.mock('@post0/frontend/components/layout/user.context', () => ({
  useUser: () => ({
    id: 'u1',
    orgId: 'o1',
    role: 'USER',
    post0Guest: false,
    workspacePlan: app.workspacePlan,
    tier: { ai: app.ai },
  }),
}));

vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => api.request,
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string, values?: Record<string, any>) =>
    fallback.replace(/\{\{(\w+)\}\}/g, (_match, name) =>
      String(values?.[name])
    ),
}));
vi.mock('@post0/react/toaster/toaster', () => ({
  useToaster: () => ({ show: api.toast }),
}));
vi.mock('@post0/react/form/button', () => ({
  Button: ({ children, onClick }: React.ComponentProps<'button'>) => (
    <button onClick={onClick}>{children}</button>
  ),
}));

const PAGE = 2;

const checked = (extra: Partial<ListenerRun> = {}): ListenerRun => ({
  running: false,
  checkedAt: '2026-12-26T00:04:10.000Z',
  found: 41,
  error: null,
  unavailable: [],
  ...extra,
});
const running = (): ListenerRun =>
  checked({ running: true, checkedAt: null, found: 0 });

const listener = (n: number, extra: Partial<Listener> = {}): Listener => ({
  id: `l${n}`,
  name: n === 1 ? 'Home cooks' : 'Plant people',
  description: 'People stuck on what to cook on weeknights.',
  questions: ['how do I plan meals for a week'],
  active: true,
  lastRun: checked(),
  ...extra,
});

const match = (
  n: number,
  extra: Partial<ListenerMatch> = {}
): ListenerMatch => ({
  id: `m${n}`,
  listenerId: 'l1',
  site: 'reddit.com',
  url: `https://www.reddit.com/r/cooking/comments/${n}`,
  title: `Question ${n}`,
  snippet: `Someone asks ${n}`,
  score: 80 + n,
  idea: `Idea ${n}`,
  usedAt: null,
  createdAt: '2026-12-26T00:04:02.000Z',
  ...extra,
});

// A stand-in for the API, with the server's rules that the screen depends on
let listeners: Listener[];
let matches: ListenerMatch[];
let dismissed: Set<string>;
let refuse: Record<string, { status: number; message: unknown }>;
// requests that are never answered, as the shared fetch leaves some
let unanswered: Set<string>;
// requests answered only when the test calls answer[...]
let holdBack: Set<string>;
let answer: Record<string, () => void>;

const reply = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

const serve = (path: string, init: RequestInit = {}) => {
  const method = init.method ?? 'GET';
  const body = init.body ? JSON.parse(init.body as string) : undefined;
  if (unanswered.has(`${method} ${path}`)) {
    return new Promise(() => {});
  }
  if (holdBack.delete(`${method} ${path}`)) {
    return new Promise((resolve) => {
      answer[`${method} ${path}`] = () => resolve(serve(path, init));
    });
  }
  const refusal = refuse[`${method} ${path}`];
  if (refusal) {
    return reply({ message: refusal.message }, refusal.status);
  }
  if (path === '/listeners' && method === 'GET') {
    return reply({ limit: 2, listeners: structuredClone(listeners) });
  }
  if (path === '/listeners' && method === 'POST') {
    const made = listener(listeners.length + 1, {
      ...body,
      lastRun: body.active ? running() : null,
    });
    listeners = [...listeners, made];
    return reply(made);
  }
  if (path.startsWith('/listeners/matches?')) {
    const query = new URLSearchParams(path.split('?')[1]);
    const list = matches.filter(
      (item) =>
        !dismissed.has(item.id) &&
        listeners.some((one) => one.id === item.listenerId) &&
        (!query.get('listenerId') ||
          item.listenerId === query.get('listenerId'))
    );
    const page = Number(query.get('page'));
    return reply({
      pages: Math.ceil(list.length / PAGE),
      results: structuredClone(list.slice((page - 1) * PAGE, page * PAGE)),
    });
  }
  if (path.startsWith('/listeners/matches/')) {
    const item = matches.find((one) => path.endsWith(`/${one.id}`))!;
    if (body.used !== undefined) {
      item.usedAt = body.used ? '2026-12-26T01:00:00.000Z' : null;
    }
    if (body.dismissed !== undefined) {
      dismissed[body.dismissed ? 'add' : 'delete'](item.id);
    }
    return reply(item);
  }
  const [, , id, action] = path.split('/');
  const one = listeners.find((item) => item.id === id)!;
  if (action === 'run') {
    if (one.lastRun?.error) {
      one.lastRun = running();
    }
    return reply(one.lastRun);
  }
  if (method === 'DELETE') {
    listeners = listeners.filter((item) => item !== one);
    return reply({ id });
  }
  Object.assign(one, body);
  return reply(one);
};

const calls = () =>
  api.request.mock.calls.map(([path, init]) => ({
    path: path as string,
    method: (init?.method ?? 'GET') as string,
    body: init?.body ? JSON.parse(init.body) : undefined,
  }));
const sent = (method: string) => calls().filter((c) => c.method === method);

beforeEach(() => {
  listeners = [listener(1)];
  matches = [match(1), match(2)];
  dismissed = new Set();
  refuse = {};
  unanswered = new Set();
  holdBack = new Set();
  answer = {};
  Object.assign(app, {
    ai: true,
    workspacePlan: undefined,
    paywallKey: undefined,
    createEnabled: false,
  });
  api.push.mockReset();
  api.toast.mockReset();
  api.request.mockReset();
  api.request.mockImplementation(serve);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// The modal store is global, so a dialog left open by one test would show up
// in the next one.
const CloseLeftoverModals = (): null => {
  const { closeAll } = useModals();
  useEffect(() => {
    closeAll();
  }, [closeAll]);
  return null;
};

const open = () =>
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <CloseLeftoverModals />
      <ModalManagerInner />
      <ListeningView />
    </SWRConfig>
  );

const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const card = (idea: string) => within(screen.getByText(idea).closest('li')!);
const statusText = () =>
  screen
    .getAllByRole('status')
    .map((node) => node.textContent)
    .join(' | ');

it('takes a first listener, checks until the run ends, then stops asking', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  listeners = [];
  matches = [];
  open();

  expect(await screen.findByText('Hear what people ask about')).toBeTruthy();
  press('Add listener');
  type('Name', '  Home cooks ');
  type('Who do you want to hear from?', 'People stuck on what to cook');
  type('Question 1', ' how do I plan meals ');
  press('Add a question');
  press('Save');

  await screen.findByRole('heading', { name: 'Home cooks' });
  expect(sent('POST')[0].body).toEqual({
    name: 'Home cooks',
    description: 'People stuck on what to cook',
    questions: ['how do I plan meals'],
    active: true,
  });
  expect(screen.queryByLabelText('Name')).toBeNull();
  expect(statusText()).toContain('Checking now.');
  expect(
    await screen.findByText('Ideas show up here when the check is done.')
  ).toBeTruthy();

  listeners[0].lastRun = checked();
  matches = [match(1)];
  await act(() => vi.advanceTimersByTimeAsync(5000));

  expect(await screen.findByText('Idea 1')).toBeTruthy();
  expect(statusText()).toContain('Read 41 new conversations.');
  const asked = api.request.mock.calls.length;
  await act(() => vi.advanceTimersByTimeAsync(20000));
  expect(api.request.mock.calls.length).toBe(asked);
});

it('says in plain words what a form is missing, and sends nothing', async () => {
  open();
  await screen.findByRole('heading', { name: 'Home cooks' });
  press('Add listener');

  press('Save');
  expect(screen.getByRole('alert').textContent).toBe('Give it a name.');
  type('Name', 'Plant people');
  type('Who do you want to hear from?', 'short');
  press('Save');
  expect(screen.getByRole('alert').textContent).toBe(
    'Say a bit more about who you want to hear from.'
  );
  type('Who do you want to hear from?', 'People whose plants keep dying');
  press('Save');
  expect(screen.getByRole('alert').textContent).toBe(
    'Add at least one question.'
  );
  expect(sent('POST')).toEqual([]);
});

it.each([
  [400, 'You can have 2 listeners, delete one first.'],
  [409, 'Your listeners just changed, try again.'],
  [503, 'Listening is not turned on.'],
])(
  'shows the reason of a %i and keeps what was typed',
  async (status, text) => {
    refuse['POST /listeners'] = { status, message: text };
    open();
    await screen.findByRole('heading', { name: 'Home cooks' });
    press('Add listener');
    type('Name', 'Plant people');
    type('Who do you want to hear from?', 'People whose plants keep dying');
    type('Question 1', 'why is my plant yellow');

    const asked = sent('GET').length;

    press('Save');

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(text)
    );
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe(
      'Plant people'
    );
    // what was refused may mean the list behind the form is out of date
    await waitFor(() => expect(sent('GET').length).toBeGreaterThan(asked));
  }
);

it('keeps the words of a crash to itself', async () => {
  refuse['POST /listeners/l1/run'] = { status: 500, message: 'ECONNRESET' };
  open();
  await screen.findByRole('heading', { name: 'Home cooks' });

  press('Check now: Home cooks');

  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith(
      'That did not work. Try again.',
      'warning'
    )
  );
});

it('edits a listener with the whole body', async () => {
  open();
  await screen.findByRole('heading', { name: 'Home cooks' });
  press('Edit: Home cooks');
  expect((screen.getByLabelText('Question 1') as HTMLInputElement).value).toBe(
    'how do I plan meals for a week'
  );
  type('Name', 'Busy cooks');
  press('Save');

  await screen.findByRole('heading', { name: 'Busy cooks' });
  expect(sent('PUT')[0]).toEqual({
    path: '/listeners/l1',
    method: 'PUT',
    body: {
      name: 'Busy cooks',
      description: 'People stuck on what to cook on weeknights.',
      questions: ['how do I plan meals for a week'],
      active: true,
    },
  });
});

it('offers no new listener at the limit, and says why', async () => {
  listeners = [listener(1), listener(2)];
  open();

  expect(
    await screen.findByText(
      'You can have 2 listeners. Delete one to add another.'
    )
  ).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Add listener' })).toBeNull();
});

it('says so when today was already checked', async () => {
  open();
  await screen.findByRole('heading', { name: 'Home cooks' });

  press('Check now: Home cooks');

  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith(
      'Already checked today. Next check is tomorrow.',
      'success'
    )
  );
  expect(sent('POST')[0].path).toBe('/listeners/l1/run');
});

it('shows why a check failed and tries it again', async () => {
  listeners = [
    listener(1, {
      lastRun: checked({ error: 'We could not check today. Try again.' }),
    }),
  ];
  open();
  await screen.findByRole('heading', { name: 'Home cooks' });
  expect(statusText()).toContain('We could not check today. Try again.');

  press('Try again: Home cooks');

  await waitFor(() => expect(statusText()).toContain('Checking now.'));
});

it('names the sources that did not answer', async () => {
  listeners = [
    listener(1, {
      lastRun: checked({ unavailable: ['Reddit and Quora'] }),
    }),
  ];
  open();

  expect(
    await screen.findByText('Reddit and Quora did not answer.')
  ).toBeTruthy();
});

it('turns a listener off and on, and says when the server refuses', async () => {
  open();
  await screen.findByRole('heading', { name: 'Home cooks' });
  const toggle = () =>
    screen.getByRole('switch', { name: 'Check Home cooks once a day' });

  fireEvent.click(toggle());
  await waitFor(() =>
    expect(toggle().getAttribute('aria-checked')).toBe('false')
  );
  expect(screen.queryByRole('button', { name: /^Check now/ })).toBeNull();
  expect(sent('PUT')[0].body.active).toBe(false);

  refuse['PUT /listeners/l1'] = {
    status: 400,
    message: "You have used today's checks, try again tomorrow.",
  };
  fireEvent.click(toggle());
  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith(
      "You have used today's checks, try again tomorrow.",
      'warning'
    )
  );
  expect(toggle().getAttribute('aria-checked')).toBe('false');
});

it('deletes a listener and its ideas only after a yes', async () => {
  open();
  await screen.findByText('Idea 1');

  press('Delete: Home cooks');
  expect(
    await screen.findByText('Home cooks and its ideas will be removed.')
  ).toBeTruthy();
  press('Cancel');
  expect(sent('DELETE')).toEqual([]);

  await waitFor(() =>
    expect(
      (
        screen.getByRole('button', {
          name: 'Delete: Home cooks',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false)
  );
  press('Delete: Home cooks');
  await screen.findByText('Delete this listener?');
  fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0]);

  expect(await screen.findByText('Hear what people ask about')).toBeTruthy();
  expect(sent('DELETE')[0].path).toBe('/listeners/l1');
});

it('shows the idea with its source, and opens only a web link', async () => {
  matches = [match(1), match(2, { url: 'javascript:alert(1)' })];
  open();
  await screen.findByText('Idea 1');

  expect(card('Idea 1').getByText('reddit.com')).toBeTruthy();
  expect(card('Idea 1').getByLabelText('Match 81/100')).toBeTruthy();
  expect(card('Idea 1').getByText('Question 1')).toBeTruthy();
  const link = card('Idea 1').getByRole('link', {
    name: /^Open conversation:/,
  });
  expect(link.getAttribute('href')).toBe(
    'https://www.reddit.com/r/cooking/comments/1'
  );
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel')).toBe('noreferrer');
  expect(card('Idea 2').queryByRole('link')).toBeNull();
});

// What a "Make a video" link carries to the Create page
const videoIdea = async (idea: string) => {
  app.createEnabled = true;
  matches = [match(1, { idea })];
  open();
  const link = await screen.findByRole('link', { name: /^Make a video:/ });
  const address = new URL(link.getAttribute('href')!, 'https://app.test');
  expect(address.pathname).toBe('/create');
  expect(address.searchParams.get('format')).toBe('tips');
  return address.searchParams.get('idea');
};

it.each([
  'Dinner & dessert? #1 tip: 100% = done + more',
  'Dinner in 10 minutes \u{1F35D}',
  'a'.repeat(500),
])('takes the idea to the Create page as it is (%#)', async (idea) => {
  expect(await videoIdea(idea)).toBe(idea);
});

it.each([
  ['a'.repeat(500) + 'tail', 'a'.repeat(500)],
  // the cut falls inside the emoji, and half of one has no place in an address
  ['a'.repeat(499) + '\u{1F35D} tail', 'a'.repeat(499)],
])('cuts a long idea to 500 characters (%#)', async (idea, carried) => {
  expect(await videoIdea(idea)).toBe(carried);
});

it('offers no video while the Create page is off', async () => {
  open();
  await screen.findByText('Idea 1');

  expect(screen.queryByRole('link', { name: /^Make a video:/ })).toBeNull();
});

it('copies an idea', async () => {
  const writeText = vi.fn(async () => undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  open();
  await screen.findByText('Idea 2');

  fireEvent.click(card('Idea 2').getByRole('button', { name: /^Copy idea:/ }));

  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith('Copied', 'success')
  );
  expect(writeText).toHaveBeenCalledWith('Idea 2');
});

it('marks an idea used and not used', async () => {
  open();
  await screen.findByText('Idea 1');

  fireEvent.click(card('Idea 1').getByRole('button', { name: /^Mark used:/ }));
  expect(await card('Idea 1').findByText('Used')).toBeTruthy();

  fireEvent.click(
    card('Idea 1').getByRole('button', { name: /^Mark not used:/ })
  );
  await waitFor(() => expect(card('Idea 1').queryByText('Used')).toBeNull());
  expect(sent('PUT').map((call) => call.body)).toEqual([
    { used: true },
    { used: false },
  ]);
});

it('dismisses an idea and brings it back with Undo', async () => {
  open();
  await screen.findByText('Idea 1');

  fireEvent.click(card('Idea 1').getByRole('button', { name: /^Dismiss:/ }));
  await waitFor(() => expect(screen.queryByText('Idea 1')).toBeNull());
  await screen.findByRole('button', { name: 'Undo' });
  press('Undo');

  expect(await screen.findByText('Idea 1')).toBeTruthy();
  expect(sent('PUT').map((call) => call.body)).toEqual([
    { dismissed: true },
    { dismissed: false },
  ]);
});

it('says there is nothing left once the last idea is dismissed', async () => {
  matches = [match(1)];
  open();
  await screen.findByText('Idea 1');

  fireEvent.click(card('Idea 1').getByRole('button', { name: /^Dismiss:/ }));

  expect(await screen.findByText('No ideas left')).toBeTruthy();
});

it('keeps an idea on screen when the dismiss does not save', async () => {
  refuse['PUT /listeners/matches/m1'] = { status: 500, message: 'boom' };
  open();
  await screen.findByText('Idea 1');

  fireEvent.click(card('Idea 1').getByRole('button', { name: /^Dismiss:/ }));

  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith(
      'That change did not save. Try again.',
      'warning'
    )
  );
  expect(screen.getByText('Idea 1')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
});

it.each([
  [checked(), true, 'Read 41 new conversations, none to show'],
  [checked({ found: 0 }), true, 'Nothing new this time'],
  [checked(), false, 'Listening is off'],
  [null, true, 'No ideas yet'],
])('says why there is no idea (%#)', async (lastRun, active, title) => {
  listeners = [listener(1, { lastRun, active })];
  matches = [];
  open();

  expect(await screen.findByText(title)).toBeTruthy();
});

it('shows the ideas of one listener when picked, and loads more', async () => {
  listeners = [listener(1), listener(2)];
  matches = [match(1), match(2), match(3), match(4, { listenerId: 'l2' })];
  open();
  await screen.findByText('Idea 1');
  expect(screen.queryByText('Idea 3')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();

  press('See all ideas');
  press('Load more');
  expect(await screen.findByText('Idea 4')).toBeTruthy();

  press('Plant people');
  await waitFor(() => expect(screen.queryByText('Idea 1')).toBeNull());
  expect(screen.getByText('Idea 4')).toBeTruthy();
  expect(calls().map((call) => call.path)).toContain(
    '/listeners/matches?page=1&listenerId=l2'
  );
});

it('offers to try again when the listeners cannot be loaded', async () => {
  refuse['GET /listeners'] = { status: 500, message: 'boom' };
  open();

  expect((await screen.findByRole('alert')).textContent).toContain(
    'Could not load your listeners.'
  );
  refuse = {};
  press('Try again');
  expect(
    await screen.findByRole('heading', { name: 'Home cooks' })
  ).toBeTruthy();
});

const button = (name: string) =>
  screen.getByRole('button', { name }) as HTMLButtonElement;

it('frees the buttons of a listener when no answer comes', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  unanswered.add('POST /listeners/l1/run');
  open();
  await screen.findByRole('heading', { name: 'Home cooks' });

  press('Check now: Home cooks');
  expect(button('Check now: Home cooks').disabled).toBe(true);
  expect(button('Delete: Home cooks').disabled).toBe(true);
  await act(() => vi.advanceTimersByTimeAsync(30000));

  expect(button('Check now: Home cooks').disabled).toBe(false);
  expect(button('Delete: Home cooks').disabled).toBe(false);
  expect(api.toast).toHaveBeenCalledWith(
    'That did not work. Try again.',
    'warning'
  );
});

it('frees the form when a save is never answered', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  unanswered.add('PUT /listeners/l1');
  open();
  await screen.findByRole('heading', { name: 'Home cooks' });
  press('Edit: Home cooks');

  press('Save');
  expect(button('Loading').disabled).toBe(true);
  await act(() => vi.advanceTimersByTimeAsync(30000));

  expect(button('Save').disabled).toBe(false);
  expect(screen.getByRole('alert').textContent).toBe(
    'That did not work. Try again.'
  );
});

const written = () => calls().filter((call) => call.method !== 'GET');

it.each([
  ['Add listener', () => press('Add listener')],
  ['Edit', () => press('Edit: Home cooks')],
  ['the switch', () => fireEvent.click(screen.getByRole('switch'))],
  ['Check now', () => press('Check now: Home cooks')],
])(
  'offers an upgrade and sends nothing from %s on a plan without AI',
  async (_name, use) => {
    app.ai = false;
    open();
    await screen.findByRole('heading', { name: 'Home cooks' });

    use();

    expect(
      await screen.findByText('You need to upgrade to use this feature')
    ).toBeTruthy();
    expect(screen.queryByLabelText('Name')).toBeNull();
    // closing the dialog must leave every control as it was
    press('Close');
    await waitFor(() =>
      expect(
        screen.queryByText('You need to upgrade to use this feature')
      ).toBeNull()
    );
    expect((screen.getByRole('switch') as HTMLButtonElement).disabled).toBe(
      false
    );
    expect(button('Check now: Home cooks').disabled).toBe(false);
    expect(written()).toEqual([]);
    expect(api.push).not.toHaveBeenCalled();
  }
);

it('takes a plan without AI to billing, and still lets it delete', async () => {
  app.ai = false;
  open();
  await screen.findByRole('heading', { name: 'Home cooks' });

  press('Check now: Home cooks');
  fireEvent.click(
    await screen.findByRole('button', { name: 'Move to billing' })
  );
  await waitFor(() => expect(api.push).toHaveBeenCalledWith('/billing'));

  press('Delete: Home cooks');
  await screen.findByText('Delete this listener?');
  fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0]);
  expect(await screen.findByText('Hear what people ask about')).toBeTruthy();
  expect(written().map((call) => call.method)).toEqual(['DELETE']);
});

it('opens the paywall where there is one', async () => {
  app.ai = false;
  app.paywallKey = 'rcb_test';
  open();
  await screen.findByRole('heading', { name: 'Home cooks' });

  press('Check now: Home cooks');

  expect(await screen.findByText('Upgrade to Post0 Pro')).toBeTruthy();
  expect(written()).toEqual([]);
});

it('leaves it to the server when the plan could not be read', async () => {
  app.ai = false;
  app.workspacePlan = 'unavailable';
  refuse['POST /listeners/l1/run'] = {
    status: 503,
    message: 'Could not verify Post0 subscription.',
  };
  open();
  await screen.findByRole('heading', { name: 'Home cooks' });

  press('Check now: Home cooks');

  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith(
      'Could not verify Post0 subscription.',
      'warning'
    )
  );
});

const onIdea = (idea: string, name: string) =>
  fireEvent.click(card(idea).getByRole('button', { name: `${name}: ${idea}` }));
const answerChange = (id: string) =>
  act(async () => answer[`PUT /listeners/matches/${id}`]());

// Says whether the text was on screen at any time since this was called
const watchFor = (text: string) => {
  let seen = false;
  const observer = new MutationObserver(() => {
    seen ||= !!screen.queryByText(text);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  return () => {
    observer.disconnect();
    return seen;
  };
};

it.each([
  ['in the order they were sent', ['m1', 'm2']],
  ['the second one first', ['m2', 'm1']],
])('keeps both of two quick dismisses, answered %s', async (_name, order) => {
  matches = [match(1), match(2), match(3)];
  holdBack.add('PUT /listeners/matches/m1');
  holdBack.add('PUT /listeners/matches/m2');
  open();
  await screen.findByText('Idea 2');

  onIdea('Idea 1', 'Dismiss');
  onIdea('Idea 2', 'Dismiss');
  await waitFor(() => expect(screen.queryByText('Idea 2')).toBeNull());
  expect(screen.queryByText('Idea 1')).toBeNull();

  const firstCameBack = watchFor('Idea 1');
  const secondCameBack = watchFor('Idea 2');
  await answerChange(order[0]);
  await answerChange(order[1]);
  expect(await screen.findByText('Idea 3')).toBeTruthy();

  expect(firstCameBack()).toBe(false);
  expect(secondCameBack()).toBe(false);
});

it('keeps both of two quick marks', async () => {
  holdBack.add('PUT /listeners/matches/m1');
  holdBack.add('PUT /listeners/matches/m2');
  open();
  await screen.findByText('Idea 2');

  onIdea('Idea 1', 'Mark used');
  onIdea('Idea 2', 'Mark used');
  await answerChange('m2');
  await answerChange('m1');

  await waitFor(() => expect(card('Idea 2').getByText('Used')).toBeTruthy());
  expect(card('Idea 1').getByText('Used')).toBeTruthy();
});

it('brings back only the idea whose dismiss did not save', async () => {
  matches = [match(1), match(2), match(3)];
  holdBack.add('PUT /listeners/matches/m1');
  holdBack.add('PUT /listeners/matches/m2');
  refuse['PUT /listeners/matches/m2'] = { status: 500, message: 'boom' };
  open();
  await screen.findByText('Idea 2');

  onIdea('Idea 1', 'Dismiss');
  onIdea('Idea 2', 'Dismiss');
  const firstCameBack = watchFor('Idea 1');
  await answerChange('m2');
  expect(await screen.findByText('Idea 2')).toBeTruthy();
  expect(screen.queryByText('Idea 1')).toBeNull();
  await answerChange('m1');

  expect(await screen.findByText('Idea 3')).toBeTruthy();
  expect(firstCameBack()).toBe(false);
});

it('moves focus into the form and back to what opened it', async () => {
  open();
  await screen.findByRole('heading', { name: 'Home cooks' });
  const opener = button('Edit: Home cooks');
  opener.focus();

  fireEvent.click(opener);
  const form = screen.getByLabelText('Name').closest('form')!;
  expect(document.activeElement).toBe(form);

  press('Cancel');
  await waitFor(() => expect(screen.queryByLabelText('Name')).toBeNull());
  expect(document.activeElement).toBe(opener);
});

it.each(['Cancel', 'Close'])(
  'keeps the form open when %s is pressed during a save',
  async (name) => {
    holdBack.add('PUT /listeners/l1');
    open();
    await screen.findByRole('heading', { name: 'Home cooks' });
    press('Edit: Home cooks');
    type('Name', 'Busy cooks');
    press('Save');

    await act(async () => press(name));
    expect(screen.queryByText('Discard changes?')).toBeNull();
    expect(screen.getByLabelText('Name')).toBeTruthy();

    await act(async () => answer['PUT /listeners/l1']());
    await waitFor(() => expect(screen.queryByLabelText('Name')).toBeNull());
  }
);

it.each([
  ['before the second one is sent', true],
  ['while the second one is on its way', false],
])(
  'keeps Undo for a dismiss saved %s when the second fails',
  async (_name, savedFirst) => {
    matches = [match(1), match(2), match(3)];
    holdBack.add('PUT /listeners/matches/m1');
    holdBack.add('PUT /listeners/matches/m2');
    refuse['PUT /listeners/matches/m2'] = { status: 500, message: 'boom' };
    open();
    await screen.findByText('Idea 2');

    onIdea('Idea 1', 'Dismiss');
    if (savedFirst) {
      await answerChange('m1');
    }
    onIdea('Idea 2', 'Dismiss');
    if (!savedFirst) {
      await answerChange('m1');
    }
    await answerChange('m2');
    expect(await screen.findByText('Idea 2')).toBeTruthy();

    press('Undo');

    expect(await screen.findByText('Idea 1')).toBeTruthy();
    expect(sent('PUT').at(-1)).toEqual({
      path: '/listeners/matches/m1',
      method: 'PUT',
      body: { dismissed: false },
    });
  }
);

it('names each button after the listener or the idea it acts on', async () => {
  listeners = [
    listener(1),
    listener(2, { name: 'Tom & Jerry', lastRun: checked({ error: 'no' }) }),
  ];
  matches = [match(1), match(2, { usedAt: '2026-12-26T01:00:00.000Z' })];
  open();
  await screen.findByText('Idea 1');

  for (const name of [
    'Check now: Home cooks',
    'Edit: Home cooks',
    'Delete: Home cooks',
    'Try again: Tom & Jerry',
    'Copy idea: Idea 1',
    'Mark used: Idea 1',
    'Mark not used: Idea 2',
    'Dismiss: Idea 1',
  ]) {
    expect(button(name)).toBeTruthy();
  }
  expect(
    screen.getByRole('link', { name: 'Open conversation: Idea 1' })
  ).toBeTruthy();
});

it('folds the listeners away once there are ideas, not when one failed', async () => {
  open();
  await screen.findByText('Idea 1');
  const fold = () =>
    screen.getByText('Listening for “Home cooks”').closest('details')!;
  expect(
    screen.getByRole('heading', { name: '2 ideas from real questions' })
  ).toBeTruthy();
  expect(fold().open).toBe(false);
  cleanup();

  listeners = [listener(1, { lastRun: checked({ error: 'no' }) })];
  open();
  await screen.findByText('Idea 1');
  expect(fold().open).toBe(true);
});

it('shows three ideas, and the others when asked', async () => {
  matches = [match(1), match(2), match(3), match(4)];
  api.request.mockImplementation((path: string, init?: RequestInit) =>
    path.startsWith('/listeners/matches?')
      ? reply({ pages: 1, results: structuredClone(matches) })
      : serve(path, init)
  );
  open();
  await screen.findByText('Idea 3');
  expect(screen.queryByText('Idea 4')).toBeNull();

  press('See all ideas');
  expect(screen.getByText('Idea 4')).toBeTruthy();
});
