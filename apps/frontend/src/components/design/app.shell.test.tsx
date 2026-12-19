import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from './app.shell';

const { fetchMock } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
}));

vi.mock('@post0/react/helpers/variable.context', () => ({
  useVariables: () => ({ post0RevenueCatKey: 'test' }),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/launches',
}));

const { menu } = vi.hoisted(() => ({
  menu: {
    primary: [] as { name: string; icon: null; path: string }[],
    secondary: [] as { name: string; icon: null; path: string }[],
  },
}));

vi.mock('@post0/frontend/components/layout/top.menu', () => ({
  useVisibleMenu: () => menu,
}));

vi.mock('@post0/frontend/components/layout/user.context', () => ({
  useUser: () => ({ name: 'Shane', email: 'shane@example.com', orgId: 'test', workspacePlan: 'free' }),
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
        organization: null,
        invoices: null,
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
    menu.primary = [];
    menu.secondary = [];
    fetchMock.mockReset();
    fetchMock.mockReturnValue(new Promise(() => {}));
  });

  it('links directly to workspace billing and settings without opening the menu', () => {
    renderShell();
    const sidebar = within(screen.getByRole('complementary'));
    expect(sidebar.getByRole('link', { name: /Billing & plans/ }).getAttribute('href')).toBe('/settings?tab=plan');
    expect(sidebar.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/settings');
  });

  it('keeps workspace navigation out of the personal menu', () => {
    menu.primary = [
      { name: 'Calendar', icon: null, path: '/launches' },
      { name: 'Channels', icon: null, path: '/channels' },
    ];
    menu.secondary = [
      { name: 'Billing', icon: null, path: '/billing' },
      { name: 'Settings', icon: null, path: '/settings' },
    ];
    renderShell();
    const sidebar = within(screen.getByRole('complementary'));
    expect(sidebar.getByRole('link', { name: 'Channels' }).getAttribute('href')).toBe('/channels');
    fireEvent.click(sidebar.getByRole('button', { name: /Shane/ }));
    const account = within(sidebar.getByRole('menu'));
    expect(account.getAllByRole('link')).toHaveLength(2);
    expect(account.getByRole('link', { name: 'Visit website' }).getAttribute('href')).toBe('/');
    expect(sidebar.getByRole('link', { name: 'Post0' }).getAttribute('href')).toBe('/launches');
    expect(account.getByRole('link', { name: 'My profile' }).getAttribute('href')).toBe('/profile');
    expect(account.getByRole('menuitem', { name: 'Log out' })).toBeTruthy();
    expect(sidebar.getAllByRole('link', { name: 'Settings' })).toHaveLength(1);
    expect(sidebar.getAllByText('Billing')).toHaveLength(1);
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

describe('AppShell mobile tab bar', () => {
  afterEach(cleanup);

  beforeEach(() => {
    menu.primary = [
      { name: 'Calendar', icon: null, path: '/launches' },
      { name: 'Media', icon: null, path: '/media' },
      { name: 'Channels', icon: null, path: '/channels' },
    ];
    menu.secondary = [
      { name: 'Billing', icon: null, path: '/billing' },
      { name: 'Settings', icon: null, path: '/settings' },
    ];
  });

  it('shows the main places as tabs and marks the current one', () => {
    renderShell();
    const tabs = screen.getByRole('navigation');

    expect(within(tabs).getByRole('link', { name: 'Channels' }).getAttribute('href')).toBe('/channels');
    const calendar = within(tabs).getByRole('link', { name: 'Calendar' });
    expect(calendar.getAttribute('href')).toBe('/launches');
    expect(calendar.getAttribute('aria-current')).toBe('page');
    expect(
      within(tabs).getByRole('link', { name: 'Media' }).getAttribute('aria-current')
    ).toBeNull();
  });

  it('opens the account sheet with the other places and Log out', () => {
    renderShell();
    const tabs = screen.getByRole('navigation');

    fireEvent.click(within(tabs).getByRole('button', { name: /Account/ }));

    const sheet = screen.getByRole('menu');
    expect(within(sheet).getByRole('link', { name: 'Billing & plans' }).getAttribute('href')).toBe('/settings?tab=plan');
    expect(within(sheet).queryByText('Channels')).toBeNull();
    expect(within(sheet).getAllByText('Billing')).toHaveLength(1);
    expect(within(sheet).getByRole('link', { name: 'My profile' }).getAttribute('href')).toBe('/profile');
    expect(
      within(sheet).getByRole('link', { name: 'Settings' }).getAttribute('href')
    ).toBe('/settings');
    expect(within(sheet).getByRole('menuitem', { name: 'Log out' })).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
