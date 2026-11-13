import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RenderAnalytics } from './render.analytics';

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }));

vi.mock('@gitroom/helpers/utils/custom.fetch', () => ({
  useFetch: () => fetchMock,
}));
vi.mock('@gitroom/frontend/components/analytics/chart-social', () => ({
  ChartSocial: () => <div>Chart</div>,
}));
vi.mock('@gitroom/frontend/components/layout/loading', () => ({
  LoadingComponent: () => <div>Loading analytics</div>,
}));
vi.mock('@gitroom/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));

const showAnalytics = () =>
  render(
    <SWRConfig value={{ provider: () => new Map(), errorRetryCount: 0 }}>
      <RenderAnalytics integration={{ id: 'channel' } as any} date={7} />
    </SWRConfig>
  );

describe('RenderAnalytics request states', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('React', React);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('explains unavailable analytics without asking users to reconnect', async () => {
    const message =
      'Pinterest analytics are unavailable in Sandbox. Use a production Pinterest connection to view analytics.';
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'ANALYTICS_UNAVAILABLE',
          message,
        }),
        { status: 422 }
      )
    );
    showAnalytics();
    expect(await screen.findByText(message)).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Refresh Channel' })
    ).toBeNull();
    expect(screen.queryByText('Loading analytics')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the reconnect action for the existing empty response', async () => {
    fetchMock.mockResolvedValue(new Response('[]', { status: 200 }));
    showAnalytics();
    expect(
      await screen.findByRole('button', { name: 'Refresh Channel' })
    ).toBeTruthy();
  });

  it('renders successful metrics', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify([
          { label: 'Impressions', data: [{ date: '2026-11-12', total: 100 }] },
        ]),
        { status: 200 }
      )
    );
    showAnalytics();
    expect(await screen.findByText('Impressions')).toBeTruthy();
    expect(screen.getByText('100')).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Refresh Channel' })
    ).toBeNull();
  });

  it('uses generic copy instead of exposing unknown server errors', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          message: 'private upstream diagnostics',
        }),
        { status: 500 }
      )
    );
    showAnalytics();
    expect(
      await screen.findByText('Analytics could not be loaded. Try again later.')
    ).toBeTruthy();
    expect(screen.queryByText('private upstream diagnostics')).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Refresh Channel' })
    ).toBeNull();
  });
});
