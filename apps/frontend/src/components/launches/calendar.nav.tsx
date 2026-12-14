'use client';

import { FC, ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ListStateFilter,
  useCalendar,
  usePostsListHead,
} from '@post0/frontend/components/launches/calendar.context';
import { NewPost } from '@post0/frontend/components/launches/new.post';
import { BulkVideos } from '@post0/frontend/components/launches/bulk.videos';
import { SectionLabel } from '@post0/frontend/components/design/primitives';
import { newDayjs } from '@post0/frontend/components/layout/set.timezone';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { useVariables } from '@post0/react/helpers/variable.context';
import { GeneratorComponent } from '@post0/frontend/components/launches/generator/generator';

const FilterButton: FC<{
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
}> = ({ label, count, active, onClick }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className="flex items-center gap-[6px] h-[38px] border-b-2 border-transparent text-[14px] text-post0-muted hover:text-post0-ink aria-pressed:border-post0-ink aria-pressed:text-post0-ink aria-pressed:font-[600] focus-visible:ring-2 focus-visible:ring-post0-ink"
  >
    {label}
    {count !== undefined && (
      <span className="text-[12px] tabular-nums">{count}</span>
    )}
  </button>
);

const SmartList: FC<{
  state: Exclude<ListStateFilter, 'all'>;
  label: string;
}> = ({ state, label }) => {
  const calendar = useCalendar();
  const { data } = usePostsListHead(state, calendar.customer);
  return (
    <FilterButton
      label={label}
      count={data?.total}
      active={calendar.display === 'list' && calendar.listState === state}
      onClick={() => {
        calendar.setFilters({
          startDate: calendar.startDate,
          endDate: calendar.endDate,
          display: 'list',
          customer: calendar.customer,
        });
        calendar.setListState(state);
      }}
    />
  );
};

export const CalendarLists: FC = () => {
  const calendar = useCalendar();
  const t = useT();
  const weekStart = newDayjs().startOf('isoWeek');
  const thisWeek =
    calendar.display === 'week' &&
    calendar.startDate === weekStart.format('YYYY-MM-DD');
  // what the week holds before the search and channel filters
  const weekCount = Object.values(calendar.channelCounts).reduce(
    (sum, count) => sum + count,
    0
  );

  return (
    <div className="flex gap-[24px] border-b border-post0-hair mobile:hidden">
      <FilterButton
        label={t('this_week', 'This week')}
        count={thisWeek && !calendar.loading ? weekCount : undefined}
        active={thisWeek}
        onClick={() =>
          calendar.setFilters({
            startDate: weekStart.format('YYYY-MM-DD'),
            endDate: weekStart.endOf('isoWeek').format('YYYY-MM-DD'),
            display: 'week',
            customer: calendar.customer,
          })
        }
      />
      <SmartList state="scheduled" label={t('upcoming', 'Upcoming')} />
      <SmartList state="draft" label={t('drafts', 'Drafts')} />
      <SmartList state="published" label={t('published', 'Published')} />
    </div>
  );
};
export const CalendarNav: FC<{
  children: ReactNode;
}> = ({ children }) => {
  const t = useT();
  const user = useUser();
  const { billingEnabled } = useVariables();
  const calendar = useCalendar();
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [compose, setCompose] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setCompose(document.getElementById('app-shell-compose'));
    setTarget(document.getElementById('app-shell-nav'));
  }, []);

  if (!target) {
    return null;
  }

  return (
    <>
      {compose &&
        createPortal(
          calendar.integrations.length > 0 && (
            <div className="pb-[14px] flex gap-[8px]">
              <NewPost />
              <BulkVideos />
              {user?.tier?.ai && billingEnabled && <GeneratorComponent />}
            </div>
          ),
          compose
        )}
      {calendar.integrations.length > 0 && createPortal(
        <>
          <div className="flex items-center justify-between px-[10px] pt-[18px] pb-[6px] shrink-0">
            <SectionLabel>{t('filter_by_channel', 'Filter by channel')}</SectionLabel>
            {calendar.selectedChannels && (
              <button type="button" className="text-[13px] hover:underline"
                onClick={() => calendar.setSelectedChannels(null)}>
                {t('clear', 'Clear')}
              </button>
            )}
          </div>
          <div className="min-h-0 overflow-y-auto pb-[10px] [scrollbar-width:thin]">
            {children}
          </div>
        </>,
        target
      )}
    </>
  );
};
