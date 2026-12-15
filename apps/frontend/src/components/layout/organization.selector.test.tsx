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
vi.mock('swr', () => ({ default: () => ({
  data: [{ id: 'one', name: 'Home' }, { id: 'two', name: 'Studio' }],
}) }));

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each(['SUPERADMIN', 'ADMIN', 'USER'])('shows rename only to the workspace owner (%s)', async role => {
  user.role = role;
  render(<OrganizationSelector />);
  fireEvent.click(screen.getByRole('button', { name: 'Switch workspace, Home' }));
  await screen.findByText('Studio');
  const link = screen.queryByText('Rename workspace')?.closest('a');
  if (role === 'SUPERADMIN') {
    expect(link?.getAttribute('href')).toBe('/settings?tab=global_settings#workspace-name');
  } else {
    expect(link).toBeUndefined();
  }
});
