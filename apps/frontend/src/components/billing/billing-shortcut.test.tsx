import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BillingShortcut } from './billing-shortcut';

const state = vi.hoisted(() => ({ plan: 'free', used: 5 }));
vi.mock('../layout/user.context', () => ({
  useUser: () => ({ orgId: 'workspace', workspacePlan: state.plan }),
}));
vi.mock('@post0/react/helpers/variable.context', () => ({
  useVariables: () => ({ post0RevenueCatKey: 'test' }),
}));
vi.mock('./use-post0-usage', () => ({
  usePost0Usage: () => ({ data: { used: state.used, limit: 5, orgId: 'workspace' } }),
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string, values: any) =>
    fallback.replace('{{used}}', values?.used).replace('{{limit}}', values?.limit),
}));
afterEach(cleanup);

it('separates the billing link from the usage control on desktop and touch', () => {
  state.plan = 'free';
  const closeSheet = vi.fn();
  render(<BillingShortcut onClick={closeSheet} />);
  const link = screen.getByRole('link', { name: 'Billing & plans' });
  expect(link.getAttribute('href')).toBe('/settings?tab=plan');
  expect(link.contains(screen.getByText('Free'))).toBe(true);
  const ring = screen.getByRole('button', { name: '5 of 5 videos used' });
  fireEvent.focus(ring);
  expect(screen.getByRole('tooltip').textContent).toContain('5/5 used');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('tooltip')).toBeNull();
  fireEvent.click(ring);
  expect(screen.getByRole('tooltip')).toBeTruthy();
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(closeSheet).not.toHaveBeenCalled();
});

it.each(['apple', 'stripe'])('shows Pro without a free quota for %s', plan => {
  state.plan = plan;
  render(<BillingShortcut />);
  expect(screen.getByText('Pro')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});

it('avoids showing a false plan while unavailable', () => {
  state.plan = 'unavailable';
  render(<BillingShortcut />);
  expect(screen.queryByText(/^(Free|Pro)$/)).toBeNull();
  expect(screen.getByRole('link')).toBeTruthy();
});
