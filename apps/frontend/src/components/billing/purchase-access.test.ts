import { expect, it } from 'vitest';
import { canPurchase } from './purchase-access';

it('requires a confirmed non-guest account for checkout', () => {
  expect(canPurchase()).toBe(false);
  expect(canPurchase(null)).toBe(false);
  expect(canPurchase({ id: '', post0Guest: false })).toBe(false);
  expect(canPurchase({ id: 'guest', post0Guest: true })).toBe(false);
  expect(canPurchase({ id: 'member', post0Guest: false })).toBe(false);
});

it('only lets the workspace owner who can manage the plan start checkout', () => {
  for (const role of ['USER', 'ADMIN']) {
    expect(canPurchase({ id: 'member', post0Guest: false, role })).toBe(false);
  }
  expect(canPurchase({ id: 'guest', post0Guest: true, role: 'SUPERADMIN' })).toBe(false);
  expect(canPurchase({ id: 'owner', post0Guest: false, role: 'SUPERADMIN' })).toBe(true);
});
