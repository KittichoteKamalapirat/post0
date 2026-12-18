import { useEffect } from 'react';
import {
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
import { InspirationBoard } from './inspiration.board';
import type { Inspiration } from './inspiration.types';

const api = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => api.request,
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string, values?: Record<string, string>) =>
    fallback.replace(/\{\{(\w+)\}\}/g, (_match, name) => String(values?.[name])),
}));
vi.mock('@post0/react/toaster/toaster', () => ({
  useToaster: () => ({ show: vi.fn() }),
}));
vi.mock('@post0/react/form/button', () => ({
  Button: ({ children, onClick }: React.ComponentProps<'button'>) => (
    <button onClick={onClick}>{children}</button>
  ),
}));

const channels = [
  { id: 'ch1', name: 'Cooking', identifier: 'tiktok', picture: '' },
  { id: 'ch2', name: 'Travel', identifier: 'youtube', picture: '' },
];

const video = (n: number, extra: Partial<Inspiration> = {}): Inspiration => ({
  id: `v${n}`,
  url: `https://www.tiktok.com/@maker/video/${n}`,
  platform: 'tiktok',
  title: `Video ${n}`,
  author: 'maker',
  cover: null,
  note: null,
  usedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  channelIds: [],
  ...extra,
});

// A stand-in for the API: two videos per page, newest first, filters applied
// the way the server does.
let saved: Inspiration[];
let removed: Inspiration[];
const calls = () =>
  api.request.mock.calls.map(([path, options]) => ({
    path: path as string,
    method: (options?.method ?? 'GET') as string,
    body: options?.body ? JSON.parse(options.body) : undefined,
  }));

const reply = (body: unknown, status = 200) =>
  Promise.resolve({
    ok: status < 400,
    status,
    json: async () => body,
  });

beforeEach(() => {
  saved = [video(1), video(2), video(3, { note: 'Great hook' })];
  removed = [];
  api.request.mockReset();
  api.request.mockImplementation((path: string, options: RequestInit = {}) => {
    const method = options.method ?? 'GET';
    const body = options.body ? JSON.parse(options.body as string) : {};
    if (path === '/integrations/list') {
      return reply({ integrations: channels });
    }
    if (path.startsWith('/inspirations?')) {
      const query = new URLSearchParams(path.split('?')[1]);
      const list = saved.filter(
        (item) =>
          (!query.get('platform') || item.platform === query.get('platform')) &&
          (query.get('unused') !== 'true' || !item.usedAt) &&
          (!query.get('channelId') ||
            item.channelIds.includes(query.get('channelId')!)) &&
          (!query.get('search') ||
            item.title?.toLowerCase().includes(query.get('search')!))
      );
      const page = Number(query.get('page'));
      return reply({
        pages: Math.max(1, Math.ceil(list.length / 2)),
        results: list.slice((page - 1) * 2, page * 2),
      });
    }
    if (path === '/inspirations' && method === 'POST') {
      if (!body.url.includes('tiktok')) {
        return reply(
          { message: 'Post0 can save Instagram, TikTok and YouTube links.' },
          400
        );
      }
      const existing = saved.find((item) => item.url === body.url);
      if (existing) {
        return reply({ inspiration: existing, created: false });
      }
      const inspiration = video(9, { id: 'new', title: 'Fresh find', url: body.url });
      saved = [inspiration, ...saved];
      return reply({ inspiration, created: true });
    }
    const one = path.match(/^\/inspirations\/(\w+)(\/restore)?$/);
    if (one) {
      if (method === 'DELETE') {
        const item = saved.find((entry) => entry.id === one[1])!;
        saved = saved.filter((entry) => entry !== item);
        removed = [item];
        return reply({ id: item.id });
      }
      if (one[2]) {
        saved = [...removed, ...saved];
        return reply(removed[0]);
      }
      const item = saved.find((entry) => entry.id === one[1])!;
      Object.assign(item, {
        ...(body.note !== undefined && { note: body.note }),
        ...(body.channelIds && { channelIds: body.channelIds }),
        ...(body.used !== undefined && {
          usedAt: body.used ? '2026-12-02T10:00:00.000Z' : null,
        }),
      });
      return reply(item);
    }
    return reply({});
  });
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});

afterEach(() => {
  cleanup();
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

const Page = () => (
  <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
    <CloseLeftoverModals />
    <ModalManagerInner />
    <InspirationBoard />
  </SWRConfig>
);

const renderBoard = async () => {
  render(<Page />);
  await screen.findByLabelText('Open Video 1');
};
const field = () => screen.getByLabelText('Link to a video');
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));
const paste = (text: string) => {
  fireEvent.change(field(), { target: { value: text } });
  press('Save');
};
const status = () => screen.getAllByRole('status')[0];

it('shows a saved link at once, taking the link out of shared text', async () => {
  await renderBoard();
  paste('Look at this https://www.tiktok.com/@maker/video/77 so good');

  await screen.findByLabelText('Open Fresh find');
  expect(calls().find((call) => call.method === 'POST')?.body).toEqual({
    url: 'https://www.tiktok.com/@maker/video/77',
  });
  expect(field()).toHaveProperty('value', '');
});

it('says so when the link was saved before, and keeps the list as it was', async () => {
  await renderBoard();
  paste('https://www.tiktok.com/@maker/video/2');

  await waitFor(() =>
    expect(status().textContent).toBe('You already saved this one.')
  );
  expect(screen.getAllByRole('button', { name: /^Open / })).toHaveLength(2);
});

it("shows the server's message for a link it cannot save", async () => {
  await renderBoard();
  paste('https://example.com/watch');

  await waitFor(() =>
    expect(status().textContent).toBe(
      'Post0 can save Instagram, TikTok and YouTube links.'
    )
  );
});

it('does not call the server when there is no link in what was pasted', async () => {
  await renderBoard();
  paste('just some words');

  expect(status().textContent).toBe('That does not look like a link.');
  expect(calls().some((call) => call.method === 'POST')).toBe(false);
});

it('asks the server for each filter and for the search', async () => {
  await renderBoard();

  press('TikTok');
  await waitFor(() =>
    expect(calls().map((call) => call.path)).toContain(
      '/inspirations?page=1&platform=tiktok'
    )
  );
  press('Not used yet');
  await waitFor(() =>
    expect(calls().map((call) => call.path)).toContain(
      '/inspirations?page=1&platform=tiktok&unused=true'
    )
  );
  fireEvent.change(screen.getByLabelText('Search saved videos'), {
    target: { value: 'video 3' },
  });
  await waitFor(() =>
    expect(calls().map((call) => call.path)).toContain(
      '/inspirations?page=1&platform=tiktok&unused=true&search=video+3'
    )
  );
  fireEvent.focus(screen.getByLabelText('Channel'));
  fireEvent.mouseDown(await screen.findByText('Travel'));
  await waitFor(() =>
    expect(calls().map((call) => call.path)).toContain(
      '/inspirations?page=1&platform=tiktok&channelId=ch2&unused=true&search=video+3'
    )
  );
});

it('loads the next page on request', async () => {
  await renderBoard();
  expect(screen.queryByLabelText('Open Video 3')).toBeNull();

  press('Load more');

  await screen.findByLabelText('Open Video 3');
  expect(calls().map((call) => call.path)).toContain('/inspirations?page=2');
});

it('loads the next page after a filter was picked', async () => {
  saved = [1, 2, 3].map((n) => video(n));
  await renderBoard();
  press('TikTok');
  await waitFor(() =>
    expect(calls().some(({ path }) => path.includes('platform=tiktok'))).toBe(
      true
    )
  );

  press('Load more');
  await screen.findByLabelText('Open Video 3');
});

it('skips no video when one is removed before the next page is loaded', async () => {
  saved = [1, 2, 3, 4, 5].map((n) => video(n));
  await renderBoard();
  press('Load more');
  await screen.findByLabelText('Open Video 4');
  saved = saved.filter((item) => item.id !== 'v1');

  press('Load more');
  await screen.findByLabelText('Open Video 5');
  expect(screen.queryByLabelText('Open Video 1')).toBeNull();
  expect(screen.getByLabelText('Open Video 3')).toBeTruthy();
});

it('removes a video and brings it back with Undo', async () => {
  await renderBoard();
  fireEvent.click(screen.getByLabelText('Open Video 1'));
  press('Remove');

  await waitFor(() => expect(screen.queryByLabelText('Open Video 1')).toBeNull());
  await screen.findByText('Removed.');
  expect(
    calls().some(
      (call) => call.method === 'DELETE' && call.path === '/inspirations/v1'
    )
  ).toBe(true);

  press('Undo');

  await screen.findByLabelText('Open Video 1');
  expect(screen.queryByText('Removed.')).toBeNull();
  expect(calls().some((call) => call.path === '/inspirations/v1/restore')).toBe(true);
});

it('copies a prompt with the links, titles and notes of the chosen videos', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  await renderBoard();

  fireEvent.click(screen.getByLabelText('Select Video 1'));
  fireEvent.click(screen.getByLabelText('Select Video 2'));
  expect(screen.getByText('2 selected')).toBeTruthy();
  press('Copy prompt');

  await screen.findByRole('button', { name: 'Copied' });
  const prompt = writeText.mock.calls[0][0] as string;
  expect(prompt).toContain('Read these 2 saved videos');
  expect(prompt).toContain('- Video 1 by maker (TikTok) https://www.tiktok.com/@maker/video/1');
  expect(prompt).toContain('Why I saved it: no note');
});

it('keeps a typed note when the dialog is closed without pressing Done', async () => {
  await renderBoard();
  fireEvent.click(screen.getByLabelText('Open Video 1'));
  fireEvent.change(await screen.findByLabelText('Why you saved it'), {
    target: { value: 'Borrow the opening line' },
  });

  fireEvent.click(screen.getByRole('button', { name: 'Close' }));

  await waitFor(() =>
    expect(
      calls().find((call) => call.method === 'PUT' && call.path === '/inspirations/v1')
        ?.body
    ).toEqual({ note: 'Borrow the opening line' })
  );
  expect(screen.queryByLabelText('Why you saved it')).toBeNull();
  await waitFor(() =>
    expect(screen.getByText('Borrow the opening line')).toBeTruthy()
  );
});

it('saves a channel and the used mark as soon as they are changed', async () => {
  await renderBoard();
  fireEvent.click(screen.getByLabelText('Open Video 1'));
  const dialog = await screen.findByRole('group', { name: 'Video 1' });

  fireEvent.click(await within(dialog).findByRole('button', { name: /Cooking/ }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Mark as used' }));

  await waitFor(() => {
    const puts = calls().filter((call) => call.method === 'PUT');
    expect(puts.map((call) => call.body)).toEqual([
      { channelIds: ['ch1'] },
      { used: true },
    ]);
  });
});

it('shows the empty state with the phone share sheet in it', async () => {
  saved = [];
  render(<Page />);

  expect(await screen.findByText('Nothing saved yet')).toBeTruthy();
  expect(screen.getByText(/share sheet on your phone/)).toBeTruthy();
});

it('offers to try again when the list cannot be loaded', async () => {
  const before = api.request.getMockImplementation()!;
  api.request.mockImplementation((path: string, options?: RequestInit) =>
    path.startsWith('/inspirations?') ? reply({}, 500) : before(path, options)
  );
  render(<Page />);

  expect((await screen.findByRole('alert')).textContent).toContain(
    'Could not load your saved videos.'
  );
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
});

it('opens the video in a new tab for http links and offers no link for anything else', async () => {
  saved = [video(1), video(2, { url: 'javascript:alert(1)' })];
  await renderBoard();

  fireEvent.click(screen.getByLabelText('Open Video 1'));
  const link = await screen.findByRole('link', { name: /Open video/ });
  expect(link.getAttribute('href')).toBe('https://www.tiktok.com/@maker/video/1');
  expect(link.getAttribute('rel')).toBe('noreferrer');
  expect(link.getAttribute('target')).toBe('_blank');
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));

  fireEvent.click(screen.getByLabelText('Open Video 2'));
  await screen.findByLabelText('Why you saved it');
  expect(screen.queryByRole('link', { name: /Open video/ })).toBeNull();
});
