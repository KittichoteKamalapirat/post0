'use client';

import {
  getDateRange,
  useCalendar,
  useNow,
  usePostsListHead,
  ListStateFilter,
} from '@post0/frontend/components/launches/calendar.context';
import clsx from 'clsx';
import dayjs from 'dayjs';
import { FC, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SelectChannels } from '@post0/frontend/components/launches/select.channels';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { CalendarDays, List } from 'lucide-react';
import { CalendarLists } from '@post0/frontend/components/launches/calendar.nav';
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
import { CalendarViewOptionsMenu } from '@post0/frontend/components/launches/calendar.view.options';
import { SelectChevron } from '@post0/react/form/select.chevron';
import { FilterIcon, SearchIcon } from '@post0/frontend/components/ui/icons';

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

  const view =
    calendar.display === 'day' || calendar.display === 'month'
      ? calendar.display
      : 'week';
  const isListView = calendar.display === 'list';
  const setMode = (mode: string) => {
    if (mode === 'calendar' && isListView) {
      calendar.resumeCalendar();
    } else if (mode === 'list' && !isListView) {
      calendar.setFilters({
        startDate: calendar.startDate,
        endDate: calendar.endDate,
        display: 'list',
        customer: calendar.customer,
      });
    }
  };

  const showRange = (display: 'day' | 'week' | 'month', date?: string) => {
    calendar.setFilters({
      ...getDateRange(display, date),
      display,
      customer: calendar.customer,
    });
  };

  const navigate = (step: number) => {
    if (isListView) {
      calendar.setListPage(calendar.listPage + step);
      return;
    }
    const date = newDayjs(calendar.startDate).add(step, view);
    showRange(view, date.format('YYYY-MM-DD'));
  };

  const changeRange = (view: string) => {
    if (view === calendar.display || (view !== 'week' && view !== 'month'))
      return;
    const today = newDayjs().format('YYYY-MM-DD');
    const includesToday =
      calendar.startDate <= today && today <= calendar.endDate;
    showRange(view, includesToday ? today : calendar.startDate);
  };

  return (
    <div className="flex flex-col gap-[18px] mobile:gap-[12px] select-none">
      <div className="flex flex-wrap items-center gap-[8px]">
        <Segmented
          value={isListView ? 'list' : 'calendar'}
          options={[
            {
              value: 'calendar',
              label: t('calendar', 'Calendar'),
              icon: CalendarDays,
            },
            { value: 'list', label: t('list', 'List'), icon: List },
          ]}
          onChange={setMode}
        />
        <div className="flex-1 mobile:hidden" />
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
        <input
          type="search"
          aria-label={t('search_posts', 'Search posts')}
          value={calendar.search}
          onChange={(e) => calendar.setSearch(e.target.value)}
          placeholder={t('search_posts', 'Search posts')}
          ref={searchRef}
          className={clsx(
            'h-[34px] w-[200px] mobile:h-[40px] mobile:w-full mobile:order-last rounded-full bg-post0-fill px-[14px] text-[13px] text-post0-ink placeholder:text-post0-placeholder outline-none focus-visible:ring-2 focus-visible:ring-post0-ink',
            !searchOpen && !calendar.search && 'mobile:hidden'
          )}
        />
      </div>
      {isListView && <CalendarLists />}
      <div className="flex flex-wrap items-center gap-[8px]">
        <div className="flex-1 min-w-[200px] mobile:basis-full">
          <CalendarSummary />
        </div>
        {/* the arrows turn the days of the calendar, or the pages of a long list */}
        {(!isListView || calendar.listTotalPages > 1) && (
          <>
            <RoundButton
              label={t('previous', 'Previous')}
              onClick={() => navigate(-1)}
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
              onClick={() => navigate(1)}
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
            onClick={() => showRange(view)}
            className="h-[32px] mobile:h-[40px] px-[14px] rounded-full bg-white border border-post0-line text-[13.5px] font-[600] hover:bg-post0-hover"
          >
            {t('today', 'Today')}
          </button>
        )}
        {!isListView &&
          (calendar.display === 'day' ? (
            <button
              type="button"
              onClick={() => showRange(calendar.dayOrigin, calendar.startDate)}
              className="flex items-center justify-center gap-[8px] h-[32px] mobile:h-[40px] mobile:w-full px-[14px] rounded-full bg-white border border-post0-line text-[13.5px] font-[600] hover:bg-post0-hover"
            >
              <Chevron back />
              {calendar.dayOrigin === 'month'
                ? t('back_to_month', 'Back to Month')
                : t('back_to_week', 'Back to Week')}
            </button>
          ) : (
            <div className="flex items-center gap-[8px] mobile:w-full">
              <Segmented
                value={calendar.display}
                options={[
                  { value: 'week', label: t('week', 'Week') },
                  { value: 'month', label: t('month', 'Month') },
                ]}
                onChange={changeRange}
              />
              <CalendarViewOptionsMenu />
            </div>
          ))}
      </div>
      {filtersOpen && (
        <BottomSheet
          title={t('select_channels', 'Select Channels')}
          onClose={() => setFiltersOpen(false)}
          button={{
            label: t('done', 'Done'),
            onClick: () => setFiltersOpen(false),
          }}
        >
          <SelectChannels list onDialog={() => setFiltersOpen(false)} />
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
  options: { value: string; label: string; icon?: typeof List }[];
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
          'flex items-center justify-center gap-[6px] px-[14px] rounded-full whitespace-nowrap transition-colors mobile:flex-1 mobile:px-[8px]',
          value === option.value
            ? 'bg-white text-post0-ink font-[600] shadow-[0_1px_2px_rgba(36,43,46,0.12)]'
            : 'text-post0-muted hover:text-post0-ink'
        )}
      >
        {option.icon && <option.icon size={16} aria-hidden="true" />}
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
  return days
    ? `${days}d ${hours}h`
    : hours
    ? `${hours}h ${rest}m`
    : `${rest}m`;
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

const listTitle = (
  state: ListStateFilter,
  t: ReturnType<typeof useT>
): string =>
  ({
    'this-week': t('this_week', 'This week'),
    all: t('all_posts', 'All posts'),
    scheduled: t('upcoming', 'Upcoming'),
    draft: t('drafts', 'Drafts'),
    published: t('published', 'Published'),
  }[state]);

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

// Phones use a compact selector in place of the filter tabs.
const ListStateSelect: FC = () => {
  const t = useT();
  const { listState, setListState } = useCalendar();
  return (
    <span className="hidden mobile:block relative shrink-0 mobile:w-full">
      <select
        aria-label={t('show_posts', 'Show')}
        value={listState}
        onChange={(e) => setListState(e.target.value as ListStateFilter)}
        className="h-[34px] mobile:h-[40px] mobile:w-full ps-[14px] pe-[34px] rounded-full bg-white border border-post0-line text-[13.5px] font-[600] text-post0-ink outline-none appearance-none cursor-pointer hover:bg-post0-hover focus-visible:ring-2 focus-visible:ring-post0-ink"
      >
        {(
          [
            'all',
            'this-week',
            'scheduled',
            'draft',
            'published',
          ] as ListStateFilter[]
        ).map((state) => (
          <option key={state} value={state}>
            {listTitle(state, t)}
          </option>
        ))}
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
    <div className="flex flex-1 min-w-0 flex-wrap items-center gap-x-[18px] gap-y-[10px]">
      <div className="min-w-0">
        <h1 className="text-[30px] mobile:text-[20px] font-[700] tracking-[-0.025em] leading-[1.15]">
          {isListView
            ? listTitle(listState, t)
            : rangeTitle(display, newDayjs(startDate), newDayjs(endDate))}
        </h1>
        <div className="text-[13.5px] mobile:text-[12px] text-post0-muted">
          {t('times_in', 'Times in')} {getTimezone()}
        </div>
      </div>
      {next && nextDate && (
        <button
          type="button"
          onClick={showNext}
          className="min-w-0 max-w-full mobile:w-full flex items-center gap-[10px] px-[14px] py-[9px] rounded-[14px] bg-white border border-post0-line text-start hover:bg-post0-hover"
        >
          <span className="w-[8px] h-[8px] shrink-0 rounded-full bg-post0-green shadow-[0_0_0_3px_rgba(0,188,125,0.18)]" />
          <span className="min-w-0">
            <b className="block text-[14px] font-[600]">
              {t('next_post_in', 'Next post in')}{' '}
              {countdown(nextDate.diff(now))}
            </b>
            <span className="block truncate text-[12px] text-post0-muted">
              {stripHtmlValidation('none', next.content, false, true, false)} ·{' '}
              {next.integration.name} ·{' '}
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
