import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from './app.shell';

const { fetchMock } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/launches',
}));

vi.mock('@post0/frontend/components/layout/top.menu', () => ({
  useVisibleMenu: () => ({ primary: [] as never[], secondary: [] as never[] }),
}));

vi.mock('@post0/frontend/components/layout/user.context', () => ({
  useUser: () => ({ name: 'Shane', email: 'shane@example.com' }),
}));

vi.mock('@post0/react/helpers/delete.dialog', () => ({
  deleteDialog: vi.fn().mockResolvedValue(true),
}));

vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => fetchMock,
}));

vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));

const renderShell = () =>
  render(
    <AppShell
      title="Calendar"
      utilities={{
        streak: null,
        organization: null,
        invoices: null,
        language: null,
        feedback: null,
        notifications: null,
      }}
    >
      <div />
    </AppShell>
  );

describe('AppShell account menu', () => {
  afterEach(cleanup);

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockReturnValue(new Promise(() => {}));
  });

  it('opens from the account row with Settings and Log out', () => {
    renderShell();
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Shane/ }));

    expect(screen.getByRole('menu')).toBeTruthy();
    expect(
      screen.getByText('Settings').closest('a')?.getAttribute('href')
    ).toBe('/settings');
    expect(screen.getByRole('menuitem', { name: 'Log out' })).toBeTruthy();
  });

  it('closes on Escape', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: /Shane/ }));

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('logs out from the menu', async () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: /Shane/ }));

    fireEvent.click(screen.getByRole('menuitem', { name: 'Log out' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/user/logout', {
        method: 'POST',
      });
    });
  });
});
