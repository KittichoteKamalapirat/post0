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
