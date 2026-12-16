import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SettingsNavigation } from './settings-navigation';

vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));
afterEach(cleanup);

it('puts billing beside General and matches subscription searches without revealing unauthorized tabs', () => {
  const select = vi.fn();
  render(<SettingsNavigation tab="global_settings" select={select} list={[
    { tab: 'global_settings', label: 'General' },
    { tab: 'apps', label: 'Apps' },
    { tab: 'plan', label: 'Billing & plans' },
  ]} />);
  expect(screen.getAllByRole('button').map(el => el.textContent)).toEqual(['General', 'Billing & plans', 'Apps']);
  const search = screen.getByRole('searchbox');
  fireEvent.change(search, { target: { value: 'subscription' } });
  fireEvent.click(screen.getByRole('button'));
  expect(select).toHaveBeenCalledWith('plan');
  fireEvent.change(search, { target: { value: 'webhooks' } });
  expect(screen.queryByRole('button')).toBeNull();
});

it('keeps legacy search terms and hides empty groups and retired settings', () => {
  const select = vi.fn();
  render(<SettingsNavigation tab="sets" select={select} list={[
    { tab: 'sets', label: 'Post templates' },
    { tab: 'signatures', label: 'Saved captions' },
    { tab: 'autopost', label: 'RSS to drafts' },
    { tab: 'plugs', label: 'Auto-engagement' },
    { tab: 'agents', label: 'AI agents & API' },
    { tab: 'integrations', label: 'Integrations' },
  ]} />);
  expect(screen.getAllByRole('heading').map(el => el.textContent)).toEqual([
    'Publishing', 'Automations', 'Developer',
  ]);
  for (const [term, tab] of [['sets','sets'], ['signature','signatures'], ['feed','autopost'], ['repost','plugs'], ['mcp','agents']]) {
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: term } });
    fireEvent.click(screen.getByRole('button'));
    expect(select).toHaveBeenLastCalledWith(tab);
  }
});
