import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { InspirationBoard } from './inspiration.board';
import { InspirationViews } from './inspiration.views';

const state = vi.hoisted(() => ({
  request: vi.fn(),
  listeningEnabled: false,
  post0Guest: false,
  search: '',
}));

vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => state.request,
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));
vi.mock('@post0/react/toaster/toaster', () => ({
  useToaster: () => ({ show: vi.fn() }),
}));
vi.mock('@post0/react/form/button', () => ({
  Button: ({ children }: React.ComponentProps<'button'>) => (
    <button>{children}</button>
  ),
}));
vi.mock('@post0/react/helpers/variable.context', () => ({
  useVariables: () => ({ listeningEnabled: state.listeningEnabled }),
}));
vi.mock('@post0/frontend/components/layout/user.context', () => ({
  useUser: () => ({ post0Guest: state.post0Guest }),
}));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(state.search),
  useRouter: () => ({ push: vi.fn() }),
}));

const reply = (body: unknown) =>
  Promise.resolve({ ok: true, status: 200, json: async () => body });

beforeEach(() => {
  state.listeningEnabled = false;
  state.post0Guest = false;
  state.search = '';
  window.history.replaceState(null, '', '/inspiration');
  state.request.mockReset();
  state.request.mockImplementation((path: string) => {
    if (path === '/integrations/list') {
      return reply({ integrations: [] });
    }
    if (path === '/listeners') {
      return reply({ limit: 2, listeners: [] });
    }
    return reply({ pages: 0, results: [] });
  });
});
afterEach(cleanup);

const open = (page: React.ReactElement) =>
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      {page}
    </SWRConfig>
  );

const askedForListeners = () =>
  state.request.mock.calls.some(([path]) =>
    String(path).startsWith('/listeners')
  );

it.each([
  ['with the switch off', false, false],
  ['with the switch off and a listening address', false, true],
  ['for a guest workspace', true, true],
])('is the saved board alone %s', async (_name, enabled, asked) => {
  state.listeningEnabled = enabled;
  state.post0Guest = enabled;
  state.search = asked ? 'view=listening' : '';

  const board = open(<InspirationBoard />);
  await screen.findByText('Nothing saved yet');
  const today = board.container.innerHTML;
  cleanup();

  const page = open(<InspirationViews />);
  await screen.findByText('Nothing saved yet');

  expect(page.container.innerHTML).toBe(today);
  expect(screen.queryByRole('button', { name: 'Listening' })).toBeNull();
  expect(askedForListeners()).toBe(false);
});

it('starts on Saved and puts Listening in the address', async () => {
  state.listeningEnabled = true;
  open(<InspirationViews />);

  await screen.findByText('Nothing saved yet');
  expect(
    screen.getByRole('button', { name: 'Saved' }).getAttribute('aria-pressed')
  ).toBe('true');

  fireEvent.click(screen.getByRole('button', { name: 'Listening' }));
  expect(window.location.search).toBe('?view=listening');
});

it('shows listening in place of the board at its address', async () => {
  state.listeningEnabled = true;
  state.search = 'view=listening';
  window.history.replaceState(null, '', '/inspiration?view=listening');
  open(<InspirationViews />);

  expect(await screen.findByText('Hear what people ask about')).toBeTruthy();
  expect(screen.queryByLabelText('Link to a video')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
  await waitFor(() => expect(window.location.search).toBe(''));
});

it.each([
  ['Saved', ''],
  ['Listening', 'view=listening'],
])('adds no history entry when %s is already showing', async (name, search) => {
  state.listeningEnabled = true;
  state.search = search;
  window.history.replaceState(null, '', `/inspiration?${search}`);
  open(<InspirationViews />);
  const entries = window.history.length;

  fireEvent.click(await screen.findByRole('button', { name }));

  expect(window.history.length).toBe(entries);
});
