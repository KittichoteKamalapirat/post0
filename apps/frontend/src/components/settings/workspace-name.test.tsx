import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SWRConfig } from 'swr';
import { Toaster } from '@post0/react/toaster/toaster';
import { WorkspaceName } from './workspace-name';

const request = vi.hoisted(() => vi.fn());
vi.mock('@post0/helpers/utils/custom.fetch', () => ({ useFetch: () => request }));
vi.mock('../layout/user.context', () => ({
  useUser: () => ({ role: 'SUPERADMIN', orgId: 'one' }),
}));
vi.mock('./workspace-actions', () => ({ WorkspaceActions: (): null => null }));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));

afterEach(() => {
  cleanup();
  request.mockReset();
});

async function rename(ok: boolean) {
  request.mockResolvedValueOnce({ ok: true, json: async () => [{ id: 'one', name: 'Home' }] })
    .mockResolvedValueOnce({ ok, json: async () => ({ id: 'one', name: 'Studio' }) });
  render(<SWRConfig value={{ provider: () => new Map() }}><Toaster /><WorkspaceName /></SWRConfig>);
  fireEvent.change(await screen.findByDisplayValue('Home'), { target: { value: 'Studio' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
}

it('confirms a successful rename in the shared toast and keeps the hint', async () => {
  await rename(true);
  expect(await screen.findByText('Workspace name updated.')).toBeTruthy();
  expect(screen.getByText('Everyone in this workspace will see this name.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
  expect(screen.queryByText('Workspace name updated.')).toBeNull();
});

it('keeps a failed save inline with the draft available for retry', async () => {
  await rename(false);
  expect(await screen.findByText(/Couldn’t update/)).toBeTruthy();
  expect(screen.getByDisplayValue('Studio')).toBeTruthy();
  expect(screen.queryByText('Workspace name updated.')).toBeNull();
});
