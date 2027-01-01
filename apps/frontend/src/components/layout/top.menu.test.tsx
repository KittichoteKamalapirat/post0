import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useVisibleMenu } from './top.menu';

const state = vi.hoisted(() => ({
  createEnabled: false,
  toolsEnabled: false,
  leagueEnabled: false,
  listeningEnabled: false,
  commentsEnabled: false,
  post0Guest: false,
}));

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
    createEnabled: state.createEnabled,
    toolsEnabled: state.toolsEnabled,
    leagueEnabled: state.leagueEnabled,
    listeningEnabled: state.listeningEnabled,
    commentsEnabled: state.commentsEnabled,
  }),
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));

const paths = () =>
  renderHook(() => useVisibleMenu()).result.current.primary.map(
    (item) => item.path
  );

beforeEach(() => {
  state.createEnabled = false;
  state.toolsEnabled = false;
  state.leagueEnabled = false;
  state.listeningEnabled = false;
  state.commentsEnabled = false;
  state.post0Guest = false;
});

it('shows Create only while its beta is on, and never to a guest', () => {
  expect(paths()).not.toContain('/create');

  state.createEnabled = true;
  expect(paths()).toContain('/create');

  state.post0Guest = true;
  expect(paths()).not.toContain('/create');
});

it('shows the League only while its beta is on, and never to a guest', () => {
  expect(paths()).not.toContain('/league');

  state.leagueEnabled = true;
  expect(paths()).toContain('/league');

  state.post0Guest = true;
  expect(paths()).not.toContain('/league');
});

it('shows Tools only while its beta is on, and never to a guest', () => {
  expect(paths()).not.toContain('/creator-tools');

  state.toolsEnabled = true;
  expect(paths()).toContain('/creator-tools');

  state.post0Guest = true;
  expect(paths()).not.toContain('/creator-tools');
});

it('shows Listening only while its beta is on, and never to a guest', () => {
  expect(paths()).not.toContain('/inspiration?view=listening');

  state.listeningEnabled = true;
  expect(paths()).toContain('/inspiration?view=listening');

  state.post0Guest = true;
  expect(paths()).not.toContain('/inspiration?view=listening');
});

it('shows Comments only while its beta is on, and never to a guest', () => {
  expect(paths()).not.toContain('/comments');

  state.commentsEnabled = true;
  expect(paths()).toContain('/comments');

  state.post0Guest = true;
  expect(paths()).not.toContain('/comments');
});
