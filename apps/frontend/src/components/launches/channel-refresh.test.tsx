import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { RefreshChannels } from './channel-refresh';

const { request, show, mutate } = vi.hoisted(() => ({
  request: vi.fn(),
  show: vi.fn(),
  mutate: vi.fn(),
}));
vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => request,
}));
vi.mock('@post0/react/toaster/toaster', () => ({
  useToaster: () => ({ show }),
}));
vi.mock('swr', () => ({ useSWRConfig: () => ({ mutate }) }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const row = { id: 'alpha', refreshInformation: true, inBetweenSteps: false };

it('refreshes eligible channels once and continues after errors', async () => {
  request
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce(Response.json({ refreshed: true }));
  render(
    <RefreshChannels
      rows={[
        row,
        { ...row, id: 'beta', refreshNeeded: true },
        { ...row, id: 'gamma', inBetweenSteps: true },
        { ...row, id: 'other', refreshInformation: false },
        { ...row, id: 'delta' },
      ]}
    />
  );
  fireEvent.click(screen.getByRole('button'));
  await waitFor(() =>
    expect(show).toHaveBeenCalledWith(
      expect.stringContaining('1 of 4'),
      'warning'
    )
  );
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    '/integrations/alpha/refresh-information',
    '/integrations/delta/refresh-information',
  ]);
  expect(mutate).toHaveBeenCalledTimes(1);
});

it('does not show a refresh button without supported channels', () => {
  render(<RefreshChannels rows={[{ ...row, refreshInformation: false }]} />);
  expect(screen.queryByRole('button')).toBeNull();
});
