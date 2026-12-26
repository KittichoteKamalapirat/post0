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
import { useAddProvider } from '@post0/frontend/components/launches/add.provider.component';
import { PlusIcon } from '@post0/frontend/components/ui/icons';
import { SectionLabel } from '@post0/frontend/components/design/primitives';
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
    className="flex shrink-0 items-center gap-[6px] h-[38px] border-b-2 border-transparent text-[14px] text-post0-muted hover:text-post0-ink aria-pressed:border-post0-ink aria-pressed:text-post0-ink aria-pressed:font-[600] focus-visible:ring-2 focus-visible:ring-post0-ink"
  >
    {label}
    {count !== undefined && (
      <span className="text-[12px] tabular-nums">{count}</span>
    )}
  </button>
);

const SmartList: FC<{
  state: Exclude<ListStateFilter, 'all' | 'this-week'>;
  label: string;
}> = ({ state, label }) => {
  const calendar = useCalendar();
  const { data } = usePostsListHead(state, calendar.customer);
  return (
    <FilterButton
      label={label}
      count={data?.total}
      active={calendar.listState === state}
      onClick={() => calendar.setListState(state)}
    />
  );
};

export const CalendarLists: FC = () => {
  const calendar = useCalendar();
  const t = useT();
  return (
    <div className="flex gap-[24px] overflow-x-auto border-b border-post0-hair mobile:hidden">
      <FilterButton
        label={t('all_posts', 'All posts')}
        active={calendar.listState === 'all'}
        onClick={() => calendar.setListState('all')}
      />
      <FilterButton
        label={t('this_week', 'This week')}
        active={calendar.listState === 'this-week'}
        onClick={() => calendar.setListState('this-week')}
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
  const addChannel = useAddProvider(update);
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
            <button
              type="button"
              onClick={addChannel}
              className="flex w-full min-h-[60px] items-center gap-[10px] ps-[8px] pe-[6px] py-[5px] rounded-[8px] text-[14px] font-[600] hover:bg-post0-hover outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
            >
              <span className="grid place-items-center w-[40px] h-[40px] border border-dashed border-post0-chevron rounded-full text-post0-muted">
                <PlusIcon size={18} />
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
