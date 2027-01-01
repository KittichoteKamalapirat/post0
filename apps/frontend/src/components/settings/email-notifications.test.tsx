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
vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => request,
}));
// the current workspace has no SEO here: the switch goes by all of them
vi.mock('@post0/frontend/components/layout/user.context', () => ({
  useUser: () => ({ seoEnabled: false }),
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
  sendMilestoneEmails: true,
  sendWeeklyResultEmails: true,
};

afterEach(() => {
  cleanup();
  request.mockReset();
});

const show = async (
  seoInAnyWorkspace = true,
  milestonesEnabled = false,
  weeklyResultEnabled = false
) => {
  request.mockResolvedValue({
    ok: true,
    json: async () => ({
      ...SAVED,
      seoInAnyWorkspace,
      milestonesEnabled,
      weeklyResultEnabled,
    }),
  });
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

it('offers the switch from a workspace without SEO when another has it', async () => {
  await show();

  expect(
    screen.getByRole('switch', { name: 'Weekly SEO emails' })
  ).toBeTruthy();
});

it('offers no such switch to a person with SEO in none of them', async () => {
  await show(false);

  expect(
    screen.queryByRole('switch', { name: 'Weekly SEO emails' })
  ).toBeNull();
});

it('offers the milestone emails switch only while they are on', async () => {
  await show(false);
  expect(
    screen.queryByRole('switch', { name: 'Milestone emails' })
  ).toBeNull();
  cleanup();

  await show(false, true);
  fireEvent.click(screen.getByRole('switch', { name: 'Milestone emails' }));

  await waitFor(() =>
    expect(JSON.parse(request.mock.lastCall![1].body)).toEqual({
      ...SAVED,
      sendMilestoneEmails: false,
    })
  );
});

it('offers the weekly result switch only while it is on', async () => {
  await show(false);
  expect(
    screen.queryByRole('switch', { name: 'Weekly result emails' })
  ).toBeNull();
  cleanup();

  await show(false, false, true);
  fireEvent.click(screen.getByRole('switch', { name: 'Weekly result emails' }));

  await waitFor(() =>
    expect(JSON.parse(request.mock.lastCall![1].body)).toEqual({
      ...SAVED,
      sendWeeklyResultEmails: false,
    })
  );
});
