'use client';

import {
  useCalendar,
  useNow,
  usePostsListHead,
  ListStateFilter,
} from '@post0/frontend/components/launches/calendar.context';
import clsx from 'clsx';
import dayjs from 'dayjs';
import { FC, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SelectCustomer } from '@post0/frontend/components/launches/select.customer';
import { SelectChannels } from '@post0/frontend/components/launches/select.channels';
import { useT } from '@post0/react/translation/get.transation.service.client';
import i18next from 'i18next';
import {
  fromUtc,
  getTimezone,
  newDayjs,
} from '@post0/frontend/components/layout/set.timezone';
import {
  RoundButton,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import { stripHtmlValidation } from '@post0/helpers/utils/strip.html.validation';
import { isUSCitizen } from '@post0/frontend/components/launches/helpers/isuscitizen.utils';
import { BottomSheet } from '@post0/frontend/components/ui/bottom.sheet.component';
import { SelectChevron } from '@post0/react/form/select.chevron';
import {
  FilterIcon,
  SearchIcon,
} from '@post0/frontend/components/ui/icons';

// Helper function to get start and end dates based on display type
function getDateRange(
  display: 'day' | 'week' | 'month' | 'list',
  referenceDate?: string
) {
  const date = referenceDate ? newDayjs(referenceDate) : newDayjs();

  switch (display) {
    case 'day':
      return {
        startDate: date.format('YYYY-MM-DD'),
        endDate: date.format('YYYY-MM-DD'),
      };
    case 'week':
      return {
        startDate: date.startOf('isoWeek').format('YYYY-MM-DD'),
        endDate: date.endOf('isoWeek').format('YYYY-MM-DD'),
      };
    case 'month':
      return {
        startDate: date.startOf('month').format('YYYY-MM-DD'),
        endDate: date.endOf('month').format('YYYY-MM-DD'),
      };
    case 'list':
      return {
        startDate: date.format('YYYY-MM-DD'),
        endDate: date.format('YYYY-MM-DD'),
      };
  }
}

export const Filters = () => {
  const calendar = useCalendar();
  const t = useT();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) {
      searchRef.current?.focus();
    }
  }, [searchOpen]);

  // Set dayjs locale based on current language
  const currentLanguage = i18next.resolvedLanguage || 'en';
  dayjs.locale();

  const setToday = useCallback(() => {
    const today = newDayjs();
    const currentRange = getDateRange(
      calendar.display as 'day' | 'week' | 'month'
    );

    // Check if we're already showing today's range
    if (
      calendar.startDate === currentRange.startDate &&
      calendar.endDate === currentRange.endDate
    ) {
      return; // No need to set the same range
    }

    calendar.setFilters({
      startDate: currentRange.startDate,
      endDate: currentRange.endDate,
      display: calendar.display as 'day' | 'week' | 'month',
      customer: calendar.customer,
    });
  }, [calendar]);

  const setDay = useCallback(() => {
    // If already in day view and showing today, don't change
    if (calendar.display === 'day') {
      const todayRange = getDateRange('day');
      if (calendar.startDate === todayRange.startDate) {
        return;
      }
    }

    const range = getDateRange('day');
    calendar.setFilters({
      startDate: range.startDate,
      endDate: range.endDate,
      display: 'day',
      customer: calendar.customer,
    });
  }, [calendar]);

  const setWeek = useCallback(() => {
    // If already in week view and showing current week, don't change
    if (calendar.display === 'week') {
      const currentWeekRange = getDateRange('week');
      if (calendar.startDate === currentWeekRange.startDate) {
        return;
      }
    }

    const range = getDateRange('week');
    calendar.setFilters({
      startDate: range.startDate,
      endDate: range.endDate,
      display: 'week',
      customer: calendar.customer,
    });
  }, [calendar]);

  const setMonth = useCallback(() => {
    // If already in month view and showing current month, don't change
    if (calendar.display === 'month') {
      const currentMonthRange = getDateRange('month');
      if (calendar.startDate === currentMonthRange.startDate) {
        return;
      }
    }

    const range = getDateRange('month');
    calendar.setFilters({
      startDate: range.startDate,
      endDate: range.endDate,
      display: 'month',
      customer: calendar.customer,
    });
  }, [calendar]);

  const setList = useCallback(() => {
    if (calendar.display === 'list') {
      return;
    }

    const range = getDateRange('list');
    calendar.setFilters({
      startDate: range.startDate,
      endDate: range.endDate,
      display: 'list',
      customer: calendar.customer,
    });
  }, [calendar]);

  const setCustomer = useCallback(
    (customer: string) => {
      if (calendar.customer === customer) {
        return; // No need to set the same customer
      }
      calendar.setFilters({
        startDate: calendar.startDate,
        endDate: calendar.endDate,
        display: calendar.display as 'day' | 'week' | 'month',
        customer: customer,
      });
    },
    [calendar]
  );

  const next = useCallback(() => {
    const currentStart = newDayjs(calendar.startDate);
    let nextStart: dayjs.Dayjs;

    switch (calendar.display) {
      case 'day':
        nextStart = currentStart.add(1, 'day');
        break;
      case 'week':
        nextStart = currentStart.add(1, 'week');
        break;
      case 'month':
        nextStart = currentStart.add(1, 'month');
        break;
      default:
        nextStart = currentStart.add(1, 'week');
    }

    const range = getDateRange(
      calendar.display as 'day' | 'week' | 'month',
      nextStart.format('YYYY-MM-DD')
    );
    calendar.setFilters({
      startDate: range.startDate,
      endDate: range.endDate,
      display: calendar.display as 'day' | 'week' | 'month',
      customer: calendar.customer,
    });
  }, [calendar]);

  const previous = useCallback(() => {
    const currentStart = newDayjs(calendar.startDate);
    let prevStart: dayjs.Dayjs;

    switch (calendar.display) {
      case 'day':
        prevStart = currentStart.subtract(1, 'day');
        break;
      case 'week':
        prevStart = currentStart.subtract(1, 'week');
        break;
      case 'month':
        prevStart = currentStart.subtract(1, 'month');
        break;
      default:
        prevStart = currentStart.subtract(1, 'week');
    }

    const range = getDateRange(
      calendar.display as 'day' | 'week' | 'month',
      prevStart.format('YYYY-MM-DD')
    );
    calendar.setFilters({
      startDate: range.startDate,
      endDate: range.endDate,
      display: calendar.display as 'day' | 'week' | 'month',
      customer: calendar.customer,
    });
  }, [calendar]);

  const setCurrent = useCallback(
    (type: 'day' | 'week' | 'month') => () => {
      if (type === 'day') {
        setDay();
      } else if (type === 'week') {
        setWeek();
      } else if (type === 'month') {
        setMonth();
      }
    },
    [setDay, setWeek, setMonth]
  );

  const isListView = calendar.display === 'list';

  const previousPage = useCallback(() => {
    if (calendar.listPage > 0) {
      calendar.setListPage(calendar.listPage - 1);
    }
  }, [calendar]);

  const nextPage = useCallback(() => {
    if (calendar.listPage < calendar.listTotalPages - 1) {
      calendar.setListPage(calendar.listPage + 1);
    }
  }, [calendar]);

  const views: { value: string; label: string }[] = [
    { value: 'day', label: t('day', 'Day') },
    { value: 'week', label: t('week', 'Week') },
    { value: 'list', label: t('list', 'List') },
    { value: 'month', label: t('month', 'Month') },
  ];
  const setView = (view: string) =>
    (
      ({ day: setDay, week: setWeek, list: setList, month: setMonth }) as Record<
        string,
        () => void
      >
    )[view]?.();

  return (
    <div className="flex flex-col gap-[18px] mobile:gap-[12px] select-none">
      <div className="flex flex-wrap items-center gap-[8px]">
        <div className="hidden mobile:block flex-1 min-w-0">
          <h1 className="truncate text-[20px] font-[700] tracking-[-0.02em] leading-[1.2]">
            {isListView
              ? listTitle(calendar.listState, t)
              : rangeTitle(
                  calendar.display,
                  newDayjs(calendar.startDate),
                  newDayjs(calendar.endDate),
                  true
                )}
          </h1>
          <div className="text-[12px] text-post0-muted">
            {t('times_in', 'Times in')} {getTimezone()}
          </div>
        </div>
        {/* the arrows turn the days of the calendar, or the pages of a long list */}
        {(!isListView || calendar.listTotalPages > 1) && (
          <>
            <RoundButton
              label={t('previous', 'Previous')}
              onClick={isListView ? previousPage : previous}
              disabled={isListView && calendar.listPage === 0}
            >
              <Chevron back />
            </RoundButton>
            {isListView && (
              <span className="text-[13px] text-post0-muted tabular-nums">
                {t('page', 'Page')} {calendar.listPage + 1} {t('of', 'of')}{' '}
                {calendar.listTotalPages}
              </span>
            )}
            <RoundButton
              label={t('next', 'Next')}
              onClick={isListView ? nextPage : next}
              disabled={
                isListView && calendar.listPage >= calendar.listTotalPages - 1
              }
            >
              <Chevron />
            </RoundButton>
          </>
        )}
        {!isListView && (
          <button
            type="button"
            onClick={setToday}
            className="h-[32px] mobile:h-[40px] px-[14px] rounded-full bg-white border border-post0-line text-[13.5px] font-[600] hover:bg-post0-hover"
          >
            {t('today', 'Today')}
          </button>
        )}
        <div className="flex-1 mobile:hidden" />
        <div className="contents mobile:flex mobile:basis-full mobile:items-center mobile:gap-[8px]">
          <Segmented
            value={calendar.display}
            options={views}
            onChange={setView}
          />
          <RoundButton
            label={t('search_posts', 'Search posts')}
            onClick={() => setSearchOpen(!searchOpen)}
            className="hidden mobile:flex"
          >
            <SearchIcon />
          </RoundButton>
          {calendar.integrations.length > 1 && (
            <RoundButton
              label={t('select_channels', 'Select Channels')}
              onClick={() => setFiltersOpen(true)}
              className="hidden mobile:flex relative"
            >
              <FilterIcon />
              {calendar.selectedChannels && (
                <span className="absolute top-[4px] end-[4px] w-[6px] h-[6px] rounded-full bg-post0-accent" />
              )}
            </RoundButton>
          )}
        </div>
        <input
          type="search"
          value={calendar.search}
          onChange={(e) => calendar.setSearch(e.target.value)}
          placeholder={t('search_posts', 'Search posts')}
          ref={searchRef}
          className={clsx(
            'h-[34px] w-[200px] mobile:h-[40px] mobile:w-full mobile:order-last rounded-full bg-post0-fill px-[14px] text-[13px] text-post0-ink placeholder:text-post0-placeholder outline-none focus-visible:ring-2 focus-visible:ring-post0-ink',
            !searchOpen && !calendar.search && 'mobile:hidden'
          )}
        />
        <div className="contents mobile:hidden">
          <SelectCustomer
            customer={calendar.customer as string}
            onChange={(customer: string) => setCustomer(customer)}
            integrations={calendar.integrations}
          />
        </div>
      </div>
      <CalendarSummary />
      {filtersOpen && (
        <BottomSheet
          title={t('select_channels', 'Select Channels')}
          onClose={() => setFiltersOpen(false)}
          button={{
            label: t('done', 'Done'),
            onClick: () => setFiltersOpen(false),
          }}
        >
          <SelectCustomer
            list={true}
            customer={calendar.customer as string}
            onChange={(customer: string) => setCustomer(customer)}
            integrations={calendar.integrations}
          />
          <SelectChannels list={true} />
        </BottomSheet>
      )}
    </div>
  );
};

const Chevron: FC<{ back?: boolean }> = ({ back }) => (
  <svg
    width="8"
    height="12"
    viewBox="0 0 8 12"
    fill="none"
    className={clsx(back ? 'rtl:rotate-180' : 'rotate-180 rtl:rotate-0')}
  >
    <path
      d="M6.5 11L1.5 6L6.5 1"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const Segmented: FC<{
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}> = ({ value, options, onChange }) => (
  <div className="h-[34px] mobile:h-[44px] p-[3px] mobile:p-[2px] rounded-full bg-post0-fill flex text-[13px] font-[500] mobile:flex-1 mobile:overflow-x-auto">
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        onClick={() => onChange(option.value)}
        aria-pressed={value === option.value}
        className={clsx(
          'px-[14px] rounded-full whitespace-nowrap transition-colors mobile:flex-1 mobile:px-[8px]',
          value === option.value
            ? 'bg-white text-post0-ink font-[600] shadow-[0_1px_2px_rgba(36,43,46,0.12)]'
            : 'text-post0-muted hover:text-post0-ink'
        )}
      >
        {option.label}
      </button>
    ))}
  </div>
);

const countdown = (ms: number) => {
  const minutes = Math.max(1, Math.round(ms / 60000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = String(minutes % 60).padStart(2, '0');
  return days ? `${days}d ${hours}h` : hours ? `${hours}h ${rest}m` : `${rest}m`;
};

const rangeTitle = (
  display: string,
  start: dayjs.Dayjs,
  end: dayjs.Dayjs,
  short = false
) => {
  if (display === 'day') {
    return start.format(short ? 'ddd, MMM D' : 'dddd, MMMM D');
  }
  if (display === 'month') {
    return start.format('MMMM YYYY');
  }
  return start.isSame(end, 'month')
    ? `${start.format(short ? 'MMM D' : 'MMMM D')} – ${end.format('D')}`
    : `${start.format('MMM D')} – ${end.format('MMM D')}`;
};

// what the list shows, from the sidebar's lists
const listTitle = (
  state: ListStateFilter,
  t: ReturnType<typeof useT>
): string =>
  ({
    all: t('all_posts', 'All posts'),
    scheduled: t('upcoming', 'Upcoming'),
    draft: t('drafts', 'Drafts'),
    published: t('published', 'Published'),
  })[state];

// numbers still on their way show as a block, not as a false zero
const Stat: FC<{ value: number; label: string; loading?: boolean }> = ({
  value,
  label,
  loading,
}) => (
  <div>
    {loading ? (
      <Skeleton className="h-[24px] w-[28px] mb-[2px]" />
    ) : (
      <div className="text-[22px] font-[700] tracking-[-0.02em] tabular-nums leading-[1.1]">
        {value.toLocaleString()}
      </div>
    )}
    <div className="text-[12.5px] text-post0-muted">{label}</div>
  </div>
);

// which posts the list shows: the sidebar's lists, or all of them
const ListStateSelect: FC = () => {
  const t = useT();
  const { listState, setListState } = useCalendar();
  return (
    <span className="relative shrink-0 mobile:w-full">
      <select
        aria-label={t('show_posts', 'Show')}
        value={listState}
        onChange={(e) => setListState(e.target.value as ListStateFilter)}
        className="h-[34px] mobile:h-[40px] mobile:w-full ps-[14px] pe-[34px] rounded-full bg-white border border-post0-line text-[13.5px] font-[600] text-post0-ink outline-none appearance-none cursor-pointer hover:bg-post0-hover focus-visible:ring-2 focus-visible:ring-post0-ink"
      >
        {(['all', 'scheduled', 'draft', 'published'] as ListStateFilter[]).map(
          (state) => (
            <option key={state} value={state}>
              {listTitle(state, t)}
            </option>
          )
        )}
      </select>
      <SelectChevron />
    </span>
  );
};

// the range in view, the next post going out and what the range holds
const CalendarSummary: FC = () => {
  const t = useT();
  const {
    display,
    startDate,
    endDate,
    posts,
    postDates,
    loading,
    listState,
    customer,
    setFilters,
    setSelected,
  } = useCalendar();
  const now = useNow();
  const isListView = display === 'list';

  // the next post counts from now, whatever range the calendar shows
  const { data: scheduled } = usePostsListHead('scheduled', customer);
  const next = useMemo(
    () =>
      scheduled?.posts.find((post: { publishDate: string }) =>
        fromUtc(post.publishDate).isAfter(now)
      ),
    [scheduled, now]
  );
  const nextDate = next ? fromUtc(next.publishDate) : undefined;

  const upcoming = useMemo(
    () =>
      posts.filter(
        (post) => post.state === 'QUEUE' && postDates.get(post).isAfter(now)
      ),
    [posts, postDates, now]
  );
  const published = posts.filter((post) => post.state === 'PUBLISHED').length;

  // shows the next post in the calendar: the range it is in, then selected
  const showNext = useCallback(() => {
    if (!next || !nextDate) {
      return;
    }
    const view = isListView ? 'week' : (display as 'day' | 'week' | 'month');
    const day = nextDate.format('YYYY-MM-DD');
    if (isListView || day < startDate || day > endDate) {
      const range = getDateRange(view, day);
      setFilters({ ...range, display: view, customer });
    }
    setSelected(next.id);
  }, [next, nextDate, isListView, display, startDate, endDate, customer]);

  return (
    <div className="flex flex-wrap items-center gap-x-[28px] gap-y-[14px]">
      <div className="min-w-0 mobile:hidden">
        <h1 className="text-[30px] font-[700] tracking-[-0.025em] leading-[1.15]">
          {isListView
            ? listTitle(listState, t)
            : rangeTitle(display, newDayjs(startDate), newDayjs(endDate))}
        </h1>
        <div className="text-[13.5px] text-post0-muted">
          {t('times_in', 'Times in')} {getTimezone()}
        </div>
      </div>
      {next && nextDate && (
        <button
          type="button"
          onClick={showNext}
          className="min-w-0 mobile:w-full flex items-center gap-[10px] px-[14px] py-[9px] rounded-[14px] bg-white border border-post0-line text-start hover:bg-post0-hover"
        >
          <span className="w-[8px] h-[8px] shrink-0 rounded-full bg-post0-green shadow-[0_0_0_3px_rgba(0,188,125,0.18)]" />
          <span className="min-w-0">
            <b className="block text-[14px] font-[600]">
              {t('next_post_in', 'Next post in')} {countdown(nextDate.diff(now))}
            </b>
            <span className="block truncate text-[12px] text-post0-muted">
              {stripHtmlValidation('none', next.content, false, true, false)}{' '}
              · {next.integration.name} ·{' '}
              {nextDate.format(
                isUSCitizen()
                  ? nextDate.diff(now, 'day') >= 6
                    ? 'MMM D, h:mm A'
                    : 'ddd h:mm A'
                  : nextDate.diff(now, 'day') >= 6
                  ? 'MMM D, HH:mm'
                  : 'ddd HH:mm'
              )}
            </span>
          </span>
        </button>
      )}
      <div className="flex-1" />
      {isListView ? (
        <ListStateSelect />
      ) : (
        <div className="flex gap-[28px] mobile:hidden">
          <Stat
            value={published}
            label={t('published', 'Published')}
            loading={loading}
          />
          <Stat
            value={upcoming.length}
            label={t('scheduled', 'Scheduled')}
            loading={loading}
          />
        </div>
      )}
    </div>
  );
};
