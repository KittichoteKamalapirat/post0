import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SWRConfig } from 'swr';
import EmailNotificationsComponent from './email-notifications.component';

const request = vi.hoisted(() => vi.fn());
const variables = vi.hoisted(() => ({ seoEnabled: true }));
vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => request,
}));
vi.mock('@post0/react/helpers/variable.context', () => ({
  useVariables: () => variables,
}));
vi.mock('@post0/react/toaster/toaster', () => ({
  useToaster: () => ({ show: vi.fn() }),
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));

const SAVED = {
  sendSuccessEmails: true,
  sendFailureEmails: true,
  sendStreakEmails: true,
  sendWeeklyScoreEmails: true,
};

afterEach(() => {
  cleanup();
  request.mockReset();
  variables.seoEnabled = true;
});

const show = async () => {
  request.mockResolvedValue({ ok: true, json: async () => SAVED });
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <EmailNotificationsComponent />
    </SWRConfig>
  );
  await screen.findByRole('switch', { name: 'Success emails' });
};

it('switches the weekly SEO emails off for the person alone', async () => {
  await show();
  // the one switch holds back both, so it names both
  expect(
    screen.getByText(
      "Receive your workspace's weekly AI score and Google rank by email"
    )
  ).toBeTruthy();

  fireEvent.click(
    screen.getByRole('switch', { name: 'Weekly SEO emails' })
  );

  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  const [path, sent] = request.mock.calls[1];
  expect(path).toBe('/user/email-notifications');
  expect(JSON.parse(sent.body)).toEqual({
    ...SAVED,
    sendWeeklyScoreEmails: false,
  });
});

it('offers no such switch where the SEO page is off', async () => {
  variables.seoEnabled = false;
  await show();

  expect(
    screen.queryByRole('switch', { name: 'Weekly SEO emails' })
  ).toBeNull();
});
