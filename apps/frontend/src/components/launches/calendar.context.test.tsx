import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  CalendarWeekProvider,
  getDateRange,
  useCalendar,
} from './calendar.context';
import { newDayjs } from '../layout/set.timezone';

import { Filters } from './filters';
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));
vi.mock('./select.channels', () => ({}));
vi.mock('./new.post', () => ({}));
vi.mock('./bulk.videos', () => ({}));
vi.mock('./generator/generator', () => ({}));
vi.mock('../layout/user.context', () => ({}));
vi.mock('@post0/react/helpers/variable.context', () => ({}));
vi.mock('../ui/bottom.sheet.component', () => ({}));
vi.mock('../design/primitives', () => ({ RoundButton: (): null => null }));
vi.mock('./helpers/isuscitizen.utils', () => ({}));
vi.mock('@post0/helpers/utils/strip.html.validation', () => ({}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock('@post0/helpers/utils/custom.fetch', () => ({
  useFetch: () => vi.fn(),
}));
vi.mock('swr', () => ({
  default: vi.fn(() => ({})),
  useSWRConfig: () => ({ mutate: vi.fn() }),
}));

afterEach(cleanup);

const calendar = () =>
  renderHook(useCalendar, {
    wrapper: ({ children }) => (
      <CalendarWeekProvider integrations={[]}>{children}</CalendarWeekProvider>
    ),
  });

it.each(['week', 'month'] as const)(
  'returns to the selected day from List and remembers its %s',
  (view) => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
    window.history.replaceState(null, '', '/launches?display=' + view);
    const { result, unmount } = calendar();
    act(() => result.current.openDay(newDayjs('2026-12-31')));
    expect(result.current.display).toBe('day');
    act(() =>
      result.current.setFilters({
        ...getDateRange('day', result.current.startDate),
        display: 'list',
        customer: null,
      })
    );
    act(() => result.current.setListState('this-week'));
    act(() => result.current.resumeCalendar());
    expect(result.current).toMatchObject({
      display: 'day',
      startDate: '2026-12-31',
      endDate: '2026-12-31',
      dayOrigin: view,
    });
    unmount();
    expect(calendar().result.current.dayOrigin).toBe(view);
  }
);

it('shows ranges in Calendar and post filters only in List', () => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false });
  window.history.replaceState(
    null,
    '',
    '/launches?display=month&startDate=2026-12-01&endDate=2026-12-31'
  );
  render(
    <CalendarWeekProvider integrations={[]}>
      <Filters />
    </CalendarWeekProvider>
  );
  const click = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }));
  expect(screen.queryByRole('button', { name: 'Drafts' })).toBeNull();
  click('List');
  expect(screen.queryByRole('button', { name: 'Month' })).toBeNull();
  click('Drafts');
  click('This week');
  click('Calendar');
  expect(screen.getByRole('heading').textContent).toBe('December 2026');
  click('Week');
  expect(
    screen.getByRole('button', { name: 'Week' }).getAttribute('aria-pressed')
  ).toBe('true');
});
