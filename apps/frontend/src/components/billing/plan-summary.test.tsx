import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { CustomerInfo, Package } from '@revenuecat/purchases-js';
import { PlanSummary, subscriptionDetails } from './plan-summary';

afterEach(cleanup);

function info(
  store: string,
  productIdentifier: string,
  willRenew = true,
  periodType = 'normal'
) {
  const pro = {
    store,
    productIdentifier,
    willRenew,
    periodType,
    expirationDate: new Date('2026-12-16T12:00Z'),
  };
  return {
    entitlements: { active: { pro } },
    subscriptionsByProductIdentifier: {
      [productIdentifier]: {
        ...pro,
        isActive: true,
        price: { formattedPrice: '$12.00' },
        managementURL: 'https://billing.example/manage',
      },
    },
  } as unknown as CustomerInfo;
}

it.each([
  ['post0_pro_monthly', 'Monthly'],
  ['post0_pro_yearly_9999', 'Yearly'],
  ['post0_pro_monthly_web', 'Monthly'],
  ['post0_pro_weekly', 'Weekly'],
  ['new-product', undefined],
])('reads the purchased cycle for %s', (product, cycle) => {
  expect(subscriptionDetails('apple', info('app_store', product)).cycle).toBe(
    cycle
  );
});

it('marks only the purchased cycle and uses Apple management', () => {
  const details = subscriptionDetails(
    'apple',
    info('app_store', 'post0_pro_monthly_1499')
  );
  const pkg = (formattedPrice: string) =>
    ({ webBillingProduct: { price: { formattedPrice } } } as Package);
  render(
    <PlanSummary
      details={details}
      monthly={pkg('$14.99')}
      yearly={pkg('$99.99')}
    />
  );
  expect(screen.getAllByText(/Your billing cycle/)).toHaveLength(1);
  expect(screen.getByText(/Your billing cycle/).textContent).toContain(
    'Monthly'
  );
  expect(screen.queryByText(/Current plan/)).toBeNull();
  expect(screen.getByText('$12.00')).toBeTruthy();
  const link = screen.getByRole('link', { name: 'Manage subscription' });
  expect(link.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  expect(link.getAttribute('href')).toBe(
    'https://apps.apple.com/account/subscriptions'
  );
});

it('keeps web management available for canceled subscriptions with remaining access', () => {
  const details = subscriptionDetails(
    'stripe',
    info('rc_billing', 'post0_pro_yearly_web', false)
  );
  render(<PlanSummary details={details} />);
  expect(screen.getByText('Access until')).toBeTruthy();
  const link = screen.getByRole('link', { name: 'Manage subscription' });
  expect(link.querySelector('svg[aria-hidden="true"]')).toBeNull();
  expect(link.getAttribute('href')).toBe('https://billing.example/manage');
});

it('hides charges and management for promotional access', () => {
  render(
    <PlanSummary
      details={subscriptionDetails('stripe', info('promotional', 'gift'))}
    />
  );
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.queryByText('Last payment')).toBeNull();
});
it('never sends a web subscriber to Apple when the records disagree', () => {
  expect(
    subscriptionDetails('stripe', info('app_store', 'post0_pro_monthly')).url
  ).toBeNull();
});
it('keeps Apple management available without product data', () => {
  expect(subscriptionDetails('apple').url).toBe(
    'https://apps.apple.com/account/subscriptions'
  );
});
it('omits the last payment for trials', () => {
  expect(
    subscriptionDetails(
      'stripe',
      info('stripe', 'post0_pro_monthly_web', true, 'trial')
    ).price
  ).toBeUndefined();
});

it('falls back to support if a direct Stripe portal cannot be opened', async () => {
  render(
    <PlanSummary
      details={subscriptionDetails('stripe')}
      openPortal={async () => {
        throw new Error('Unavailable');
      }}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Manage subscription' }));
  expect((await screen.findByRole('link')).getAttribute('href')).toBe(
    'mailto:hello@post0.ai'
  );
});
