import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { OpenNewPost } from './new.post';

const state = vi.hoisted(() => ({
  calendar: {
    integrations: [],
    sets: [] as { id: string; name: string }[],
    setsLoading: true,
  },
  openModal: vi.fn(),
  compose: vi.fn(),
  search: 'newPost=true',
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(state.search),
}));
vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => async () => ({
    json: async () => ({ date: '2026-12-28T09:00:00' }),
  }),
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));
vi.mock('@post0/frontend/components/layout/new-modal', () => ({
  useModals: () => ({ openModal: state.openModal }),
}));
vi.mock('@post0/frontend/components/launches/calendar.context', () => ({
  useCalendar: () => state.calendar,
  usePostsListHead: vi.fn(),
}));
vi.mock(
  '@post0/frontend/components/launches/helpers/use.open.composer',
  () => ({ useOpenComposer: () => state.compose })
);
vi.mock('@post0/frontend/components/new-launch/add.edit.modal', () => ({
  AddEditModal: vi.fn(),
}));
vi.mock(
  '@post0/frontend/components/new-launch/modal.wrapper.component',
  () => ({ ModalWrapperComponent: vi.fn() })
);

afterEach(cleanup);

it('waits for the sets, then asks which one to start from', async () => {
  const page = render(<OpenNewPost />);
  await Promise.resolve();
  expect(state.openModal).not.toHaveBeenCalled();

  state.calendar = {
    ...state.calendar,
    sets: [{ id: 'daily', name: 'Daily' }],
    setsLoading: false,
  };
  page.rerender(<OpenNewPost />);

  await waitFor(() => expect(state.openModal).toHaveBeenCalledTimes(1));
  expect(state.openModal.mock.calls[0][0].title).toBe('Select a Set');
});

it('opens with the text of the link, as text and not as HTML', async () => {
  state.search = `newPost=true&text=${encodeURIComponent('<b>Hi\nthere')}`;
  state.calendar = { ...state.calendar, setsLoading: false };
  render(<OpenNewPost />);

  await waitFor(() => expect(state.compose).toHaveBeenCalledTimes(1));
  expect(state.compose.mock.calls[0][0]).toEqual([
    { content: '<p>&lt;b&gt;Hi</p><p>there</p>' },
  ]);
});
