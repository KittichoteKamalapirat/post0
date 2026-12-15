import { afterEach, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { SWRConfig } from 'swr';
import {
  GroupPicks,
  GroupedChannels,
  type ChannelGroup,
} from './channel-groups';
import type { Integrations } from './calendar.context';

const { request, select } = vi.hoisted(() => ({
  request: vi.fn(),
  select: vi.fn(),
}));
vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => request,
}));
vi.mock('../layout/user.context', () => ({
  useUser: () => ({ id: 'me', orgId: 'org' }),
}));
vi.mock('@post0/react/toaster/toaster', () => ({
  useToaster: () => ({ show: vi.fn() }),
}));
vi.mock('./calendar.context', () => ({
  useCalendar: () => ({
    selectedChannels: null as string[] | null,
    setSelectedChannels: select,
  }),
}));
vi.mock('@post0/react/helpers/image.with.fallback', () => ({
  default: (): null => null,
}));
vi.mock('react-dnd', () => ({ useDrop: () => [{}, vi.fn()] }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
});
function setup(groups: ChannelGroup[]) {
  const rows = ['ig', 'yt', 'pin'].map((id, i) => ({
    id,
    name: id,
    identifier: ['instagram-standalone', 'youtube', 'pinterest'][i],
  })) as Integrations[];
  request.mockImplementation(async (_url, options) => ({
    ok: true,
    json: async () =>
      options.body
        ? { ...JSON.parse(options.body), revision: 2 }
        : { organizationId: 'org', revision: 1, groups },
  }));
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <GroupedChannels
        rows={rows}
        renderRows={(_, members) =>
          members.map((r) => <span key={r.id}>Row {r.name}</span>)
        }
      />
    </SWRConfig>
  );
}
it('keeps a flat list until the first shared group is saved', async () => {
  setup([]);
  fireEvent.click(await screen.findByText(/Create group/));
  fireEvent.change(screen.getByLabelText('Group name'), {
    target: { value: 'Kodoku' },
  });
  fireEvent.click(screen.getAllByRole('checkbox')[0]);
  fireEvent.click(screen.getAllByRole('checkbox')[1]);
  fireEvent.change(screen.getByLabelText('Group photo'), {
    target: { value: 'yt' },
  });
  fireEvent.click(screen.getByText('Save group'));
  await screen.findByText('Kodoku');
  expect(screen.queryByText('Row ig')).toBeNull();
  expect(screen.getByText('Row pin')).toBeTruthy();
  await waitFor(() =>
    expect(
      request.mock.calls.some(
        ([, o]) =>
          o.method === 'PUT' &&
          JSON.parse(o.body).groups[0].ids.join() === 'yt,ig'
      )
    ).toBe(true)
  );
});
it('filters independently of expansion and reuses the individual rows', async () => {
  setup([{ id: 'group', name: 'Tennis', ids: ['ig', 'yt'] }]);
  fireEvent.click(await screen.findByText('Tennis'));
  expect(select).toHaveBeenCalledWith(['ig', 'yt']);
  fireEvent.click(screen.getByLabelText('Expand or collapse Tennis'));
  expect(screen.getByText('Row ig')).toBeTruthy();
  expect(screen.getByText('Row yt')).toBeTruthy();
  expect(screen.getByAltText('instagram-standalone').style.borderRadius).toBe(
    '22%'
  );
});

it('adds only missing, available destinations and lets a second click remove the group', async () => {
  const toggle = vi.fn();
  const groups = [{ id: 'g', name: 'Coach', ids: ['a', 'b', 'offline'] }];
  request.mockResolvedValue({
    ok: true,
    json: async () => ({ organizationId: 'org', revision: 1, groups }),
  });
  const available = [
    { id: 'a' },
    { id: 'b' },
    { id: 'offline', refreshNeeded: true },
  ] as Integrations[];
  const cache = new Map();
  const ui = (selected: string[]) => (
    <SWRConfig value={{ provider: () => cache }}>
      <GroupPicks
        available={available}
        selected={selected}
        locked={false}
        toggle={toggle}
      />
    </SWRConfig>
  );
  const { rerender } = render(ui(['a']));
  fireEvent.click(await screen.findByText(/Coach · 2 of 3 available/));
  expect(toggle.mock.calls).toEqual([[available[1]]]);
  toggle.mockClear();
  rerender(ui(['a', 'b']));
  fireEvent.click(screen.getByText(/Coach/));
  expect(toggle.mock.calls).toEqual([[available[0]], [available[1]]]);
  toggle.mockClear();
  rerender(ui(Array.from({ length: 9 }, (_, i) => String(i))));
  fireEvent.click(screen.getByText(/Coach/));
  expect(toggle).not.toHaveBeenCalled();
  expect(screen.getByRole('status').textContent).toContain('10');
});
