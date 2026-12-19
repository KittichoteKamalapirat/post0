import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useVisibleMenu } from './top.menu';

vi.mock('@post0/frontend/components/layout/user.context', () => ({
  useUser: () => ({ orgId: 'org', tier: 'PRO', role: 'ADMIN' }),
}));
vi.mock('@post0/react/helpers/variable.context', () => ({
  useVariables: () => ({ isGeneral: false, billingEnabled: false }),
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));

it('lists Inspiration between Media and Channels', () => {
  const { result } = renderHook(() => useVisibleMenu());
  const names = result.current.primary.map((item) => item.name);

  expect(names.slice(names.indexOf('Media'), names.indexOf('Channels') + 1)).toEqual([
    'Media',
    'Inspiration',
    'Channels',
  ]);
  expect(
    result.current.primary.find((item) => item.name === 'Inspiration')?.path
  ).toBe('/inspiration');
});
