'use client';

import { FC, ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import {
  ListStateFilter,
  useCalendar,
  usePostsListHead,
} from '@post0/frontend/components/launches/calendar.context';
import { NewPost } from '@post0/frontend/components/launches/new.post';
import { BulkVideos } from '@post0/frontend/components/launches/bulk.videos';
import { useAddProvider } from '@post0/frontend/components/launches/add.provider.component';
import { SectionLabel } from '@post0/frontend/components/design/primitives';
import { newDayjs } from '@post0/frontend/components/layout/set.timezone';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { useVariables } from '@post0/react/helpers/variable.context';
import { GeneratorComponent } from '@post0/frontend/components/launches/generator/generator';

const Glyph: FC<{ d: string }> = ({ d }) => (
  <svg viewBox="0 0 16 16" fill="none">
    <path
      d={d}
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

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
  update: () => void;
  children: ReactNode;
}> = ({ update, children }) => {
  const t = useT();
  const user = useUser();
  const { billingEnabled } = useVariables();
  const calendar = useCalendar();
  const addChannel = useAddProvider(update);
  const invite = useAddProvider(update, true);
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
      {createPortal(
        <>
          <div className="flex items-center gap-[4px] ps-[10px] pe-[4px] pt-[18px] pb-[6px] shrink-0">
            <Link
              href="/channels"
              className="group flex flex-1 items-center gap-[6px] py-[6px] hover:underline"
            >
              <SectionLabel>{t('channels', 'Channels')}</SectionLabel>
              <span className="w-[15px] text-post0-muted">
                <Glyph d="M2 5h3m3 0h6M2 11h6m3 0h3M5 3.5h3v3H5zM8 9.5h3v3H8z" />
              </span>
            </Link>
            <button
              type="button"
              onClick={invite}
              data-tooltip-id="tooltip"
              data-tooltip-content={t(
                'invite_link',
                'Send Invite Link to a customer to add channel'
              )}
              aria-label={t(
                'invite_link',
                'Send Invite Link to a customer to add channel'
              )}
              className="w-[22px] h-[22px] rounded-full flex items-center justify-center text-post0-muted hover:text-post0-ink hover:bg-post0-hover [&_svg]:w-[13px] [&_svg]:h-[13px]"
            >
              <Glyph d="M6.7 9.3a3 3 0 0 0 4.2 0l2-2a3 3 0 0 0-4.2-4.2l-.8.8M9.3 6.7a3 3 0 0 0-4.2 0l-2 2a3 3 0 0 0 4.2 4.2l.8-.8" />
            </button>
          </div>
          <div className="min-h-0 overflow-y-auto pb-[10px] [scrollbar-width:thin]">
            {children}
            <button
              type="button"
              onClick={addChannel}
              className="flex w-full items-center gap-[10px] mt-[4px] px-[8px] py-[6px] rounded-[10px] text-[14px] font-[600] hover:bg-post0-hover focus-visible:ring-2 focus-visible:ring-post0-ink"
            >
              <span className="grid place-items-center w-[40px] h-[38px] border border-dashed border-post0-chevron rounded-[12px] [&_svg]:w-[18px]">
                <Glyph d="M8 3v10M3 8h10" />
              </span>
              {t('add_channel', 'Add channel')}
            </button>
          </div>
        </>,
        target
      )}
    </>
  );
};
