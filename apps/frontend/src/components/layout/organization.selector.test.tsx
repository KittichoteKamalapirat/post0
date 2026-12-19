import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { OrganizationSelector } from './organization.selector';

const user = vi.hoisted(() => ({ role: 'SUPERADMIN', orgId: 'one', post0Guest: false }));
vi.mock('@post0/frontend/components/layout/user.context', () => ({ useUser: () => user }));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));
vi.mock('@post0/helpers/utils/custom.fetch', () => ({ useFetch: () => vi.fn() }));
vi.mock('@post0/react/toaster/toaster', () => ({ useToaster: () => ({ show: vi.fn() }) }));
const workspaces = vi.hoisted(() => [{ id: 'one', name: 'Home' }, { id: 'two', name: 'Studio' }]);
vi.mock('swr', () => ({ default: () => ({
  data: workspaces,
}) }));

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each(['SUPERADMIN', 'ADMIN', 'USER'])('only offers switching (%s)', async role => {
  user.role = role;
  render(<OrganizationSelector />);
  fireEvent.click(screen.getByRole('button', { name: 'Switch workspace, Home' }));
  await screen.findByText('Studio');
  expect(screen.queryByText('Rename workspace')).toBeNull();
});

it('displays a single workspace as text without a menu', () => {
  user.role = 'SUPERADMIN';
  const second = workspaces.pop()!;
  try {
    render(<OrganizationSelector />);
    expect(screen.getByText('Home')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  } finally {
    workspaces.push(second);
  }
});
