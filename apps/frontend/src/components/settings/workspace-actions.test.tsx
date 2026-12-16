import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SWRConfig } from 'swr';
import { WorkspaceActions } from './workspace-actions';

const { request, confirm } = vi.hoisted(() => ({ request: vi.fn(), confirm: vi.fn() }));
vi.mock('@post0/helpers/utils/custom.fetch', () => ({ useFetch: () => request }));
vi.mock('@post0/react/helpers/delete.dialog', () => ({ deleteDialog: confirm }));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string, vars?: { total: number }) => fallback.replace('{{total}}', String(vars?.total)),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function setup(orgId = 'home', deleteBlocked: string | null = null) {
  request.mockImplementation(async () => Response.json({
    orgId, deleteBlocked, impact: { channels: 3, scheduledPosts: 1 }, mergeSources: [{ id: 'guest', name: 'Guest' }],
  }));
  render(
    <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>
      <WorkspaceActions current={{ id: 'home', name: 'Home' }} disabled={false} />
    </SWRConfig>
  );
}

it('does not offer actions from a different active workspace', async () => {
  setup('other');
  await screen.findByRole('alert');
  expect(screen.queryByRole('button')).toBeNull();
});

it('explains why the last workspace cannot be deleted', async () => {
  setup('home', 'You can’t delete your only workspace. Join another workspace first.');
  await screen.findByText('You can’t delete your only workspace. Join another workspace first.');
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(confirm).not.toHaveBeenCalled();
});

it.each([
  ['Delete', '/user/delete-workspace', { orgId: 'home', impact: { channels: 3, scheduledPosts: 1 } }],
  ['Merge workspace', '/user/merge-workspace', { orgId: 'home', sourceId: 'guest' }],
] as const)('confirms %s and displays the server refusal', async (label, path, payload) => {
  setup();
  const button = await screen.findByRole('button', { name: label });
  confirm.mockResolvedValueOnce(false);
  fireEvent.click(button);
  await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false));
  expect(request).toHaveBeenCalledTimes(1);
  if (label === 'Delete') {
    expect(confirm.mock.calls[0][0]).toContain('disconnect 3 channels');
    expect(confirm.mock.calls[0][0]).toContain('1 scheduled post will be canceled');
  }
  confirm.mockResolvedValueOnce(true);
  request.mockResolvedValueOnce(Response.json({ message: 'Workspace changed' }, { status: 409 }));
  fireEvent.click(button);
  await screen.findByText('Workspace changed');
  expect(request).toHaveBeenCalledWith(path, { method: 'POST', body: JSON.stringify(payload) });
});
