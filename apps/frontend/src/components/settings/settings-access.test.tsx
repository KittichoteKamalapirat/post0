import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SettingsPopup } from '../layout/settings.component';

const state = vi.hoisted(() => ({ tab: '', available: false, key: '' }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/settings',
  useSearchParams: () => new URLSearchParams({ tab: state.tab }),
}));
vi.mock('../layout/user.context', () => ({
  useUser: () => ({
    orgId: 'workspace',
    publicApi: state.key,
    role: state.key ? 'ADMIN' : 'USER',
    tier: { current: 'PRO', public_api: true, autoPost: true },
  }),
}));
vi.mock('@post0/react/helpers/variable.context', () => ({
  useVariables: () => ({ isGeneral: true }),
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));
vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => async () => Response.json({}),
}));
vi.mock('@post0/react/toaster/toaster', () => ({ useToaster: vi.fn() }));
vi.mock('../layout/new-modal', () => ({ useModals: vi.fn() }));
vi.mock('../media/media.component', () => ({ showMediaBox: vi.fn() }));
vi.mock('./teams.component', () => ({ TeamsComponent: vi.fn() }));
vi.mock('./workspace-name', () => ({
  WorkspaceName: () => <span>Workspace name</span>,
}));
vi.mock('../public-api/public.component', () => ({
  PublicComponent: () => <span>API access</span>,
}));
vi.mock('../webhooks/webhooks', () => ({ Webhooks: vi.fn() }));
vi.mock('../sets/sets', () => ({ Sets: vi.fn() }));
vi.mock('./signatures.component', () => ({ SignaturesComponent: vi.fn() }));
vi.mock('../autopost/autopost', () => ({ Autopost: vi.fn() }));
vi.mock('./apps.component', () => ({
  AppsComponent: () => <span>Revoke access</span>,
}));
vi.mock('../billing/post0.paywall', () => ({ Post0Paywall: vi.fn() }));
vi.mock('../plugs/plugs', () => ({
  useEngagementChannels: () => (state.available ? [{}] : []),
  Plugs: () => <span>Channel rules</span>,
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Object.assign(state, { tab: '', available: false, key: '' });
});

it('falls back from restricted tabs, then shows only available features', () => {
  state.tab = 'agents';
  const { rerender } = render(<SettingsPopup />);
  expect(screen.getByText('Workspace name')).toBeTruthy();
  expect(screen.queryByText('AI agents & API')).toBeNull();
  expect(screen.queryByText('Auto-engagement')).toBeNull();
  expect(screen.queryByText(/shortlink/i)).toBeNull();
  expect(screen.getByText('RSS to drafts')).toBeTruthy();
  state.key = 'test';
  rerender(<SettingsPopup />);
  expect(screen.getByText('API access')).toBeTruthy();
  state.tab = 'plugs';
  state.available = true;
  rerender(<SettingsPopup />);
  expect(screen.getByText('Channel rules')).toBeTruthy();
  expect(screen.getByText('Auto-engagement')).toBeTruthy();
});

it('routes old integration links to revocation and tracks only the resolved tab', () => {
  const capture = vi.fn();
  vi.stubGlobal('posthog', { capture });
  state.tab = 'integrations';
  render(<SettingsPopup />);
  expect(screen.queryByText('Integrations')).toBeNull();
  expect(screen.getByText('Revoke access')).toBeTruthy();
  expect(capture).toHaveBeenCalledWith('settings_opened', { feature: 'apps' });
});
