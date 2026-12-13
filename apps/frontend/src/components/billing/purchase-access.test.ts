import { expect, it } from 'vitest';
import { canPurchase } from './purchase-access';

it('requires a confirmed non-guest account for checkout', () => {
  expect(canPurchase()).toBe(false);
  expect(canPurchase(null)).toBe(false);
  expect(canPurchase({ id: '', post0Guest: false })).toBe(false);
  expect(canPurchase({ id: 'guest', post0Guest: true })).toBe(false);
  expect(canPurchase({ id: 'member', post0Guest: false })).toBe(true);
});
