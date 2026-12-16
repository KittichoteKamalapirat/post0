import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, expect, it, vi } from 'vitest';
import { ApprovedAppsComponent } from './approved-apps.component';

const { request, confirm, toast } = vi.hoisted(() => ({
  request: vi.fn(),
  confirm: vi.fn(),
  toast: vi.fn(),
}));
vi.mock('../layout/user.context', () => ({
  useUser: () => ({ id: 'user', orgId: 'a' }),
}));
vi.mock('../layout/set.timezone', () => ({ getTimezone: () => 'UTC' }));
vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => request,
}));
vi.mock('@post0/react/toaster/toaster', () => ({
  useToaster: () => ({ show: toast }),
}));
vi.mock('@post0/react/helpers/delete.dialog', () => ({
  deleteDialog: confirm,
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function setup(ok = true) {
  const apps = ['ChatGPT', 'Claude', 'ChatGPT', 'Codex', 'Example'].map(
    (name, i) => ({
      id: 'grant-' + i,
      organizationId: i === 2 ? 'b' : 'a',
      createdAt: '2026-12-06T02:00:00Z',
      oauthApp: { name },
    })
  );
  request.mockImplementation(async (path: string, options?: RequestInit) => {
    if (options?.method === 'DELETE')
      return new Response(null, { status: ok ? 204 : 400 });
    return Response.json(
      path === '/user/organizations'
        ? [
            { id: 'a', name: 'Studio' },
            { id: 'b', name: 'Tennis' },
          ]
        : apps
    );
  });
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <ApprovedAppsComponent />
    </SWRConfig>
  );
  await screen.findByText('Tennis');
  fireEvent.click(screen.getByText('ChatGPT'));
}
it('groups only the display, renders the local marks, and revokes just the selected grant', async () => {
  await setup();
  expect(screen.getAllByText('ChatGPT')).toHaveLength(1);
  expect(screen.getByText('2 connections')).toBeTruthy();
  expect(document.querySelectorAll('svg[width="24"]')).toHaveLength(3);
  expect(screen.getByText('E')).toBeTruthy();
  confirm.mockResolvedValue(true);
  fireEvent.click(screen.getAllByText('Revoke')[1]);
  await waitFor(() => expect(screen.queryByText('Tennis')).toBeNull());
  expect(request).toHaveBeenCalledWith('/user/approved-apps/grant-2', {
    method: 'DELETE',
  });
  expect(screen.getByText('ChatGPT')).toBeTruthy();
  expect(screen.queryByText('2 connections')).toBeNull();
});
it('keeps both grants after cancel or failed revocation', async () => {
  await setup(false);
  confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  fireEvent.click(screen.getAllByText('Revoke')[1]);
  fireEvent.click(screen.getAllByText('Revoke')[1]);
  await waitFor(() =>
    expect(toast).toHaveBeenCalledWith('Failed to revoke access', 'warning')
  );
  expect(
    request.mock.calls.filter(([, options]) => options?.method === 'DELETE')
  ).toHaveLength(1);
  expect(screen.getByText('2 connections')).toBeTruthy();
});
