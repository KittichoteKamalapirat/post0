'use client';

import {
  useCalendar,
  useNow,
  ListStateFilter,
} from '@post0/frontend/components/launches/calendar.context';
import clsx from 'clsx';
import dayjs from 'dayjs';
import { FC, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sortBy } from 'lodash';
import { SelectCustomer } from '@post0/frontend/components/launches/select.customer';
import { SelectChannels } from '@post0/frontend/components/launches/select.channels';
import { useT } from '@post0/react/translation/get.transation.service.client';
import i18next from 'i18next';
import {
  getTimezone,
  newDayjs,
} from '@post0/frontend/components/layout/set.timezone';
import { RoundButton } from '@post0/frontend/components/design/primitives';
import { stripHtmlValidation } from '@post0/helpers/utils/strip.html.validation';
import { isUSCitizen } from '@post0/frontend/components/launches/helpers/isuscitizen.utils';
import { BottomSheet } from '@post0/frontend/components/ui/bottom.sheet.component';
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

  const setListStateFilter = useCallback(
    (next: ListStateFilter) => () => {
      if (calendar.listState === next) return;
      calendar.setListState(next);
    },
    [calendar]
  );

  const listStateOptions: { value: ListStateFilter; label: string }[] = [
    { value: 'all', label: t('all', 'All') },
    { value: 'scheduled', label: t('scheduled', 'Scheduled') },
    { value: 'draft', label: t('draft', 'Draft') },
    { value: 'published', label: t('published', 'Published') },
  ];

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
        {!isListView ? (
          <>
            <div className="hidden mobile:block flex-1 min-w-0">
              <h1 className="truncate text-[20px] font-[700] tracking-[-0.02em] leading-[1.2]">
                {rangeTitle(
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
            <RoundButton label={t('previous', 'Previous')} onClick={previous}>
              <Chevron back />
            </RoundButton>
            <RoundButton label={t('next', 'Next')} onClick={next}>
              <Chevron />
            </RoundButton>
            <button
              type="button"
              onClick={setToday}
              className="h-[32px] px-[14px] rounded-full bg-white border border-post0-line text-[13.5px] font-[600] hover:bg-post0-hover"
            >
              {t('today', 'Today')}
            </button>
          </>
        ) : (
          <>
            {calendar.listTotalPages > 1 && (
              <>
                <RoundButton
                  label={t('previous', 'Previous')}
                  onClick={previousPage}
                  disabled={calendar.listPage === 0}
                >
                  <Chevron back />
                </RoundButton>
                <span className="text-[13px] text-post0-muted tabular-nums">
                  {t('page', 'Page')} {calendar.listPage + 1} {t('of', 'of')}{' '}
                  {calendar.listTotalPages}
                </span>
                <RoundButton
                  label={t('next', 'Next')}
                  onClick={nextPage}
                  disabled={calendar.listPage >= calendar.listTotalPages - 1}
                >
                  <Chevron />
                </RoundButton>
              </>
            )}
            <Segmented
              value={calendar.listState}
              options={listStateOptions}
              onChange={(value) =>
                setListStateFilter(value as ListStateFilter)()
              }
            />
          </>
        )}
        <div className="flex-1 mobile:hidden" />
        <div className="contents mobile:flex mobile:basis-full mobile:items-center mobile:gap-[8px]">
          <Segmented
            value={calendar.display}
            options={views}
            onChange={setView}
          />
          {!isListView && (
            <RoundButton
              label={t('search_posts', 'Search posts')}
              onClick={() => setSearchOpen(!searchOpen)}
              className="hidden mobile:flex"
            >
              <SearchIcon />
            </RoundButton>
          )}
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
        {!isListView && (
          <input
            type="search"
            value={calendar.search}
            onChange={(e) => calendar.setSearch(e.target.value)}
            placeholder={t('search_posts', 'Search posts')}
            ref={searchRef}
            className={clsx(
              'h-[34px] w-[200px] mobile:w-full mobile:order-last rounded-full bg-post0-fill px-[14px] text-[13px] text-post0-ink placeholder:text-post0-placeholder outline-none focus-visible:ring-2 focus-visible:ring-post0-ink',
              !searchOpen && !calendar.search && 'mobile:hidden'
            )}
          />
        )}
        <div className="contents mobile:hidden">
          <SelectCustomer
            customer={calendar.customer as string}
            onChange={(customer: string) => setCustomer(customer)}
            integrations={calendar.integrations}
          />
        </div>
      </div>
      {!isListView && <CalendarSummary />}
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
  <div className="h-[34px] p-[3px] rounded-full bg-post0-fill flex text-[13px] font-[500] mobile:flex-1 mobile:overflow-x-auto">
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

const Stat: FC<{ value: number; label: string }> = ({ value, label }) => (
  <div>
    <div className="text-[22px] font-[700] tracking-[-0.02em] tabular-nums leading-[1.1]">
      {value.toLocaleString()}
    </div>
    <div className="text-[12.5px] text-post0-muted">{label}</div>
  </div>
);

// the range in view, the next post going out and what the range holds
const CalendarSummary: FC = () => {
  const t = useT();
  const { display, startDate, endDate, posts, postDates, setSelected } =
    useCalendar();
  const now = useNow();

  const upcoming = useMemo(
    () =>
      sortBy(
        posts.filter(
          (post) => post.state === 'QUEUE' && postDates.get(post).isAfter(now)
        ),
        (post) => postDates.get(post).valueOf()
      ),
    [posts, postDates, now]
  );
  const published = posts.filter((post) => post.state === 'PUBLISHED').length;
  const next = upcoming[0];

  return (
    <div className="flex flex-wrap items-center gap-x-[28px] gap-y-[14px]">
      <div className="min-w-0 mobile:hidden">
        <h1 className="text-[30px] font-[700] tracking-[-0.025em] leading-[1.15]">
          {rangeTitle(display, newDayjs(startDate), newDayjs(endDate))}
        </h1>
        <div className="text-[13.5px] text-post0-muted">
          {t('times_in', 'Times in')} {getTimezone()}
        </div>
      </div>
      {next && (
        <button
          type="button"
          onClick={() => setSelected(next.id)}
          className="min-w-0 mobile:w-full flex items-center gap-[10px] px-[14px] py-[9px] rounded-[14px] bg-white border border-post0-line text-start hover:bg-post0-hover"
        >
          <span className="w-[8px] h-[8px] shrink-0 rounded-full bg-post0-green shadow-[0_0_0_3px_rgba(47,138,91,0.18)]" />
          <span className="min-w-0">
            <b className="block text-[14px] font-[600]">
              {t('next_post_in', 'Next post in')}{' '}
              {countdown(postDates.get(next).diff(now))}
            </b>
            <span className="block truncate text-[12px] text-post0-muted">
              {stripHtmlValidation('none', next.content, false, true, false)}{' '}
              · {next.integration.name} ·{' '}
              {postDates
                .get(next)
                .format(isUSCitizen() ? 'ddd h:mm A' : 'ddd HH:mm')}
            </span>
          </span>
        </button>
      )}
      <div className="flex-1" />
      <div className="flex gap-[28px] mobile:hidden">
        <Stat value={published} label={t('published', 'Published')} />
        <Stat value={upcoming.length} label={t('scheduled', 'Scheduled')} />
      </div>
    </div>
  );
};
