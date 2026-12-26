import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useVisibleMenu } from '../layout/top.menu';

const state = vi.hoisted(() => ({ seoEnabled: false, post0Guest: false }));

vi.mock('@post0/frontend/components/layout/user.context', () => ({
  useUser: () => ({
    orgId: 'org',
    tier: 'PRO',
    role: 'ADMIN',
    post0Guest: state.post0Guest,
  }),
}));
vi.mock('@post0/react/helpers/variable.context', () => ({
  useVariables: () => ({
    isGeneral: false,
    billingEnabled: false,
    seoEnabled: state.seoEnabled,
  }),
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));

const entry = () =>
  renderHook(() => useVisibleMenu()).result.current.primary.find(
    (item) => item.path === '/seo'
  );

beforeEach(() => {
  state.seoEnabled = false;
  state.post0Guest = false;
});

it('has no AI search entry while the switch is off', () => {
  expect(entry()).toBeUndefined();
});

it('lists AI search when the switch is on', () => {
  state.seoEnabled = true;

  expect(entry()?.name).toBe('AI search');
});

it('never lists AI search for a guest workspace', () => {
  state.seoEnabled = true;
  state.post0Guest = true;

  expect(entry()).toBeUndefined();
});
