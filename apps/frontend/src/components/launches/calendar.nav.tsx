'use client';

import { FC, ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import useSWR from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { expandPostsList } from '@gitroom/helpers/utils/posts.list.minify';
import {
  ListStateFilter,
  useCalendar,
} from '@gitroom/frontend/components/launches/calendar.context';
import { NewPost } from '@gitroom/frontend/components/launches/new.post';
import { useAddProvider } from '@gitroom/frontend/components/launches/add.provider.component';
import {
  ListRow,
  SectionLabel,
} from '@gitroom/frontend/components/design/primitives';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { GeneratorComponent } from '@gitroom/frontend/components/launches/generator/generator';

// how many posts a list holds, from the first page of that list
const useListTotal = (state: ListStateFilter, customer: string | null) => {
  const fetch = useFetch();
  return useSWR(`posts-list-total-${state}-${customer || ''}`, async () => {
    const params = new URLSearchParams({
      page: '0',
      limit: '1',
      state,
      customer: customer || '',
    });
    return expandPostsList(await (await fetch(`/posts/list?${params}`)).json())
      .total as number;
  });
};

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

const glyphs = {
  week: 'M2.5 6h11M5 1.5v2.5M11 1.5v2.5M3.5 3h9a1 1 0 0 1 1 1v8.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z',
  scheduled: 'M8 4.5V8l2.5 1.5M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z',
  draft:
    'M9.5 1.5H4.5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-9l-3-3Zm0 0v3h3',
  published: 'M3 8.5l3 3 7-7',
  add: 'M8 3v10M3 8h10',
};

const SmartList: FC<{
  state: Exclude<ListStateFilter, 'all'>;
  label: string;
}> = ({ state, label }) => {
  const calendar = useCalendar();
  const { data: total } = useListTotal(state, calendar.customer);
  return (
    <ListRow
      icon={<Glyph d={glyphs[state]} />}
      label={label}
      count={total}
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

// The calendar's part of the sidebar: new post, the lists and the channels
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
  useEffect(() => {
    setTarget(document.getElementById('app-shell-nav'));
  }, []);

  if (!target) {
    return null;
  }

  const weekStart = newDayjs().startOf('isoWeek');
  const thisWeek =
    calendar.display === 'week' &&
    calendar.startDate === weekStart.format('YYYY-MM-DD');

  return createPortal(
    <>
      {!!calendar.integrations.length && (
        <div className="pb-[14px] flex gap-[8px]">
          <NewPost />
          {user?.tier?.ai && billingEnabled && <GeneratorComponent />}
        </div>
      )}
      <ListRow
        icon={<Glyph d={glyphs.week} />}
        label={t('this_week', 'This week')}
        count={thisWeek ? calendar.posts.length : undefined}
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
      <div className="flex items-center gap-[4px] ps-[10px] pe-[4px] pt-[18px] pb-[6px]">
        <SectionLabel className="flex-1">
          {t('channels', 'Channels')}
        </SectionLabel>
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
      <div className="flex flex-col gap-[2px]">{children}</div>
      <ListRow
        icon={<Glyph d={glyphs.add} />}
        label={t('add_channel', 'Add Channel')}
        onClick={addChannel}
      />
    </>,
    target
  );
};
