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
import { Title } from '@post0/frontend/components/layout/title';
import { AppShell } from './app.shell';

const { fetchMock } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
}));

vi.mock('@post0/react/helpers/variable.context', () => ({
  useVariables: () => ({
    post0RevenueCatKey: 'test',
    isGeneral: true,
    billingEnabled: false,
    ...flags,
  }),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => address.path,
  useSearchParams: () => new URLSearchParams(address.search),
}));

const { address, flags } = vi.hoisted(() => ({
  address: { path: '/launches', search: '' },
  flags: {
    createEnabled: false,
    toolsEnabled: false,
    leagueEnabled: false,
    seoEnabled: false,
    listeningEnabled: false,
  },
}));

vi.mock('@post0/frontend/components/layout/user.context', () => ({
  useUser: () => ({ name: 'Shane', email: 'shane@example.com', orgId: 'test', role: 'ADMIN', workspacePlan: 'free', seoEnabled: flags.seoEnabled }),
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

const switchAll = (on: boolean) =>
  (Object.keys(flags) as (keyof typeof flags)[]).forEach((flag) => {
    flags[flag] = on;
  });

beforeEach(() => {
  address.path = '/launches';
  address.search = '';
  switchAll(false);
});
afterEach(cleanup);

const names = (links: HTMLElement[]) => links.map((link) => link.textContent);

const renderShell = () =>
  render(
    <AppShell
      title={<Title />}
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
  beforeEach(() => {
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

describe('AppShell sidebar', () => {
  it('groups the pages under Posts, Ideas and Grow', () => {
    switchAll(true);
    renderShell();
    const sidebar = within(screen.getByRole('complementary'));

    expect(names(sidebar.getAllByRole('link'))).toEqual([
      'Post0',
      'Calendar',
      'Create',
      'Media',
      'Inspiration',
      'Listening',
      'Tools',
      'Analytics',
      'SEO',
      'League',
      'Channels',
      'BillingFree',
      'Settings',
    ]);
    for (const heading of ['Posts', 'Ideas', 'Grow']) {
      expect(sidebar.getByText(heading)).toBeTruthy();
    }
  });

  it('marks Listening, not Inspiration, at its address', () => {
    switchAll(true);
    address.path = '/inspiration';
    address.search = 'view=listening';
    renderShell();
    const sidebar = within(screen.getByRole('complementary'));

    expect(
      sidebar.getByRole('link', { name: 'Listening' }).getAttribute('aria-current')
    ).toBe('page');
    expect(
      sidebar.getByRole('link', { name: 'Inspiration' }).getAttribute('aria-current')
    ).toBeNull();
  });

  it('starts new things from + New, only those that are switched on', () => {
    renderShell();
    const sidebar = within(screen.getByRole('complementary'));
    fireEvent.click(sidebar.getByRole('button', { name: 'New' }));

    const menu = within(sidebar.getByRole('menu'));
    expect(names(menu.getAllByRole('menuitem'))).toEqual([
      'New post',
      'Upload media',
      'Save an idea',
    ]);
    const post = menu.getByRole('menuitem', { name: 'New post' });
    expect(post.getAttribute('href')).toBe('/launches?newPost=true');
    fireEvent.click(post);
    expect(sidebar.queryByRole('menu')).toBeNull();
  });
});

describe('AppShell on phones', () => {
  const tabs = () => within(screen.getAllByRole('navigation')[0]);

  it('has the same four tabs as the iPhone app and marks the open place', () => {
    address.path = '/media';
    renderShell();

    expect(names(tabs().getAllByRole('link'))).toEqual(['Posts', 'Ideas', 'Grow']);
    expect(tabs().getByRole('button', { name: 'Account' })).toBeTruthy();
    expect(
      tabs().getByRole('link', { name: 'Posts' }).getAttribute('aria-current')
    ).toBe('page');
    expect(
      tabs().getByRole('link', { name: 'Ideas' }).getAttribute('aria-current')
    ).toBeNull();
  });

  it('names the place and links its pages when it has more than one', () => {
    renderShell();

    expect(screen.getByRole('heading').textContent).toBe('CalendarPosts');
    // once in the sidebar, once in the row under the title
    expect(screen.getAllByRole('link', { name: 'Media' })).toHaveLength(2);
  });

  it('shows the page name alone when the place has one page', () => {
    address.path = '/inspiration';
    renderShell();

    expect(screen.getByRole('heading').textContent).toBe('Inspiration');
    expect(screen.getAllByRole('link', { name: 'Inspiration' })).toHaveLength(1);
  });

  it('has no + button on account pages', () => {
    address.path = '/channels';
    renderShell();

    expect(screen.getAllByRole('button', { name: 'New' })).toHaveLength(1);
    expect(screen.getByRole('heading').textContent).toBe('Channels');
  });

  it('opens the account sheet with the other pages and Log out', () => {
    renderShell();
    fireEvent.click(tabs().getByRole('button', { name: 'Account' }));

    const sheet = within(screen.getByRole('menu'));
    expect(sheet.getByRole('link', { name: 'Channels' }).getAttribute('href')).toBe('/channels');
    expect(sheet.getByRole('link', { name: 'Billing & plans' }).getAttribute('href')).toBe('/settings?tab=plan');
    expect(sheet.getAllByText('Billing')).toHaveLength(1);
    expect(sheet.getByRole('link', { name: 'My profile' }).getAttribute('href')).toBe('/profile');
    expect(sheet.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/settings');
    expect(sheet.getByRole('menuitem', { name: 'Log out' })).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
