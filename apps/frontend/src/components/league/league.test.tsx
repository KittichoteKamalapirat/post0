import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { League } from './league';
import type { JoinedLeague } from './league.types';

const api = vi.hoisted(() => ({
  request: vi.fn(),
  toast: vi.fn(),
  confirm: vi.fn(),
}));

vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => api.request,
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string, values?: Record<string, any>) =>
    fallback.replace(/\{\{(\w+)\}\}/g, (_match, name) =>
      String(values?.[name])
    ),
}));
vi.mock('@post0/react/toaster/toaster', () => ({
  useToaster: () => ({ show: api.toast }),
}));
vi.mock('@post0/react/helpers/delete.dialog', () => ({
  deleteDialog: api.confirm,
}));
vi.mock('@post0/frontend/components/billing/use-post0-usage', () => ({
  usePost0Referral: () => ({ data: { code: 'abc123' } }),
}));

const joined: JoinedLeague = {
  joined: true,
  name: 'Coach Andy',
  tier: 0,
  tiers: 4,
  week: {
    start: '2027-01-04',
    endsAt: new Date(Date.now() + 100 * 3_600_000).toISOString(),
    today: 2,
  },
  rank: 2,
  move: 'stay',
  moveUp: { places: 5, days: 3 },
  streak: { current: 4, best: 9, postedToday: false },
  rows: [
    {
      name: 'Serve Queen',
      days: [true, true, true, false, false, false, false],
      score: 3,
      you: false,
    },
    {
      name: 'Coach Andy',
      days: [true, true, false, false, false, false, false],
      score: 2,
      you: true,
    },
  ],
};

let league: unknown;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const show = () =>
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <League />
    </SWRConfig>
  );

beforeEach(() => {
  league = { joined: false };
  api.request.mockImplementation(
    async (_path: string, options?: RequestInit) => {
      if (options?.method === 'POST') {
        const { name } = JSON.parse(String(options.body));
        if (name === 'Taken badly') {
          return json({ message: 'Pick a name of at least 2 letters' }, 400);
        }
        league = { ...joined, name };
      }
      if (options?.method === 'DELETE') {
        league = { joined: false };
      }
      return json(league);
    }
  );
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('asks for a name first and says who will see it', async () => {
  show();

  const join = await screen.findByRole('button', { name: 'Join the League' });
  expect((join as HTMLButtonElement).disabled).toBe(true);
  expect(
    screen.getByText(/The others in your group see this name/)
  ).toBeTruthy();

  fireEvent.change(screen.getByLabelText('Your name in the League'), {
    target: { value: ' Coach Andy ' },
  });
  fireEvent.click(join);

  expect(
    await screen.findByRole('heading', { name: 'Bronze League' })
  ).toBeTruthy();
  expect(api.request).toHaveBeenCalledWith('/league', {
    method: 'POST',
    body: JSON.stringify({ name: 'Coach Andy' }),
  });
});

it('shows the reason when joining is refused', async () => {
  show();
  fireEvent.change(await screen.findByLabelText('Your name in the League'), {
    target: { value: 'Taken badly' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Join the League' }));

  await waitFor(() =>
    expect(api.toast).toHaveBeenCalledWith(
      'Pick a name of at least 2 letters',
      'warning'
    )
  );
  expect(screen.queryByRole('heading', { name: 'Bronze League' })).toBeNull();
});

it('shows the group in order, the streak to keep and the way up', async () => {
  league = joined;
  show();

  expect(
    await screen.findByText('Publish a post today to keep your 4 day streak.')
  ).toBeTruthy();
  const rows = screen.getAllByRole('listitem');
  expect(rows.map((row) => row.textContent)).toEqual([
    '1Serve Queen3',
    '2Coach AndyYou2',
  ]);
  expect(rows[1].getAttribute('aria-current')).toBe('true');
  expect(
    screen.getByLabelText('Posted on Monday, Tuesday, Wednesday')
  ).toBeTruthy();
  expect(screen.getByLabelText('Posted on Monday, Tuesday')).toBeTruthy();
  expect(
    screen.getByText(
      'To move up, be in the first 5 and post on at least 3 days.'
    )
  ).toBeTruthy();
  expect(screen.getByText(/5 days left/)).toBeTruthy();
  expect(
    (screen.getByLabelText('Your invite link') as HTMLInputElement).value
  ).toContain('/auth?ref=abc123');
});

it('says the streak is safe after a post today, and where a good week leads', async () => {
  league = {
    ...joined,
    move: 'up',
    streak: { current: 5, best: 9, postedToday: true },
  };
  show();

  expect(
    await screen.findByText('You posted today. Your streak is safe.')
  ).toBeTruthy();
  expect(
    screen.getByText(
      'If the week ended now, you would move up to the Silver League.'
    )
  ).toBeTruthy();
});

it('leaves only after the person confirms', async () => {
  league = joined;
  show();
  const leave = await screen.findByRole('button', { name: 'Leave the League' });

  api.confirm.mockResolvedValueOnce(false);
  fireEvent.click(leave);
  await waitFor(() => expect(api.confirm).toHaveBeenCalledTimes(1));
  expect(api.request).not.toHaveBeenCalledWith('/league', { method: 'DELETE' });

  api.confirm.mockResolvedValueOnce(true);
  fireEvent.click(leave);
  expect(
    await screen.findByRole('button', { name: 'Join the League' })
  ).toBeTruthy();
  expect(api.request).toHaveBeenCalledWith('/league', { method: 'DELETE' });
});

it('offers to try again when the League does not load', async () => {
  api.request.mockResolvedValue(json({}, 500));
  show();

  expect((await screen.findByRole('alert')).textContent).toContain(
    'Could not load the League.'
  );
});
