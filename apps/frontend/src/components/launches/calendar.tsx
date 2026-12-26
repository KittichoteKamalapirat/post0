'use client';

import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import React, {
  FC,
  Fragment,
  memo,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  CalendarContext,
  Integrations,
  useCalendar,
  useNow,
} from '@post0/frontend/components/launches/calendar.context';
import dayjs from 'dayjs';
import 'dayjs/locale/en';
import 'dayjs/locale/he';
import 'dayjs/locale/ru';
import 'dayjs/locale/zh';
import 'dayjs/locale/fr';
import 'dayjs/locale/es';
import 'dayjs/locale/pt';
import 'dayjs/locale/de';
import 'dayjs/locale/it';
import 'dayjs/locale/ja';
import 'dayjs/locale/ko';
import 'dayjs/locale/ar';
import 'dayjs/locale/tr';
import 'dayjs/locale/vi';
import localizedFormat from 'dayjs/plugin/localizedFormat';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import clsx from 'clsx';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { ExistingDataContextProvider } from '@post0/frontend/components/launches/helpers/use.existing.data';
import { useDrag, useDrop } from 'react-dnd';
import { Integration, Post, State, Tags } from '@prisma/client';
import { useAddProvider } from '@post0/frontend/components/launches/add.provider.component';
import { useToaster } from '@post0/react/toaster/toaster';
import { timer } from '@post0/helpers/utils/timer';
import { useUser } from '@post0/frontend/components/layout/user.context';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter';
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore';
import { groupBy, sortBy, uniqBy } from 'lodash';
import { extend } from 'dayjs';
import { isUSCitizen } from './helpers/isuscitizen.utils';
import { changeSchedule, loadSchedule, MobileSchedule } from './mobile-schedule';
import { StatisticsModal } from '@post0/frontend/components/launches/statistics';
import { MissingReleaseModal } from '@post0/frontend/components/launches/missing-release.modal';
import { useT } from '@post0/react/translation/get.transation.service.client';
import i18next from 'i18next';
import { AddEditModal } from '@post0/frontend/components/new-launch/add.edit.modal';
import { CreationMethodBadge } from '@post0/frontend/components/launches/creation.method.badge';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import { useVariables } from '@post0/react/helpers/variable.context';
import copy from 'copy-to-clipboard';
import { stripHtmlValidation } from '@post0/helpers/utils/strip.html.validation';
import {
  fromUtc,
  newDayjs,
} from '@post0/frontend/components/layout/set.timezone';
import { Button } from '@post0/react/form/button';
import type { PublicationStatus } from '@post0/frontend/components/launches/publication-status';
import {
  canDeleteCalendarPost,
  canModifyCalendarPost,
  getPublicationStatus,
  publicationToneDot,
} from '@post0/frontend/components/launches/publication-status';
import {
  CalendarIcon,
  PlusIcon,
  ResetIcon,
  SearchIcon,
} from '@post0/frontend/components/ui/icons';
import {
  pillOutlineClassName,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import {
  NewPost,
  SetSelectionModal,
} from '@post0/frontend/components/launches/new.post';
import { useMediaDirectory } from '@post0/react/helpers/use.media.directory';
import { isVideo } from '@post0/frontend/components/new-launch/composer.steps';
import { formatVideoDuration } from '@post0/frontend/components/new-launch/video-duration';
import ImageWithFallback from '@post0/react/helpers/image.with.fallback';
import {
  CalendarViewOptions,
  useCalendarViewOptions,
} from '@post0/frontend/components/launches/calendar.view.options';

// Extend dayjs with necessary plugins
extend(isSameOrAfter);
extend(isSameOrBefore);
extend(localizedFormat);

// Initialize language
const updateDayjsLocale = () => {
  const currentLanguage = i18next.resolvedLanguage || 'en';
  dayjs.locale(currentLanguage);
};

// Set dayjs locale whenever i18next language changes
i18next.on('languageChanged', () => {
  updateDayjsLocale();
});

// Initial setup
updateDayjsLocale();

// The time column of the day view
const dayGutter = 'w-[84px] mobile:w-[72px] shrink-0';

// The current time badge at the start of the now line
const NowTime: FC<{ time: string }> = ({ time }) => (
  <div className="rounded-full bg-post0-ink px-[8px] text-[11px] leading-[20px] font-[600] text-white whitespace-nowrap">
    {time}
  </div>
);

// Current time line between the slots of the day view
const DayNowLine: FC<{ now: dayjs.Dayjs; className?: string }> = ({
  now,
  className,
}) => (
  <div
    className={clsx(
      'flex items-center h-[20px] shrink-0 pointer-events-none',
      className
    )}
  >
    <div className={clsx(dayGutter, 'flex me-[16px] mobile:me-[10px]')}>
      {/* same format as the slot labels */}
      <NowTime time={now.format(isUSCitizen() ? 'hh:mm A' : 'LT')} />
    </div>
    <div className="flex-1 h-px bg-post0-ink" />
  </div>
);

// Shared hook for post actions (edit, delete, statistics)
const usePostActions = (onMutate?: () => void) => {
  const t = useT();
  const fetch = useFetch();
  const modal = useModals();
  const toaster = useToaster();
  const { integrations, reloadCalendarView } = useCalendar();

  const mutate = useCallback(() => {
    reloadCalendarView();
    onMutate?.();
  }, [reloadCalendarView, onMutate]);

  const editPost = useCallback(
    (loadPost: any, isDuplicate?: boolean) => async () => {
      const post = {
        ...loadPost,
        publishDate: loadPost.actualDate || loadPost.publishDate,
      };

      // A mobile batch shares a group across destinations. Edit the tapped row by ID.
      if (!isDuplicate && !canModifyCalendarPost(post)) {
        window.open('/p/' + post.id + '?share=true', '_blank');
        return;
      }
      if (!isDuplicate && post.creationMethod === 'POST0') {
        const scheduled = await loadSchedule(fetch, post.id);
        if (!scheduled) {
          toaster.show(t('schedule_not_editable', 'This post is no longer available to edit.'), 'warning');
          mutate();
          return;
        }
        modal.openModal({
          id: 'mobile-schedule',
          title: t('edit_scheduled_post', 'Edit scheduled post'),
          closeOnClickOutside: false, closeOnEscape: false, withCloseButton: false,
          classNames: { modal: 'w-full max-w-[520px]' },
          children: (
            <MobileSchedule post={scheduled} account={post.integration?.name}
              refresh={mutate} />
          ),
        });
        return;
      }
      const response = await fetch(`/posts/group/${post.group}`).catch(() => null);
      const data = response?.ok ? await response.json().catch((): null => null) : null;
      if (isDuplicate && post.creationMethod === 'POST0' && data?.posts) {
        data.posts = data.posts.filter((row: Post) => row.id === post.id);
      }
      if (!data?.posts?.length) {
        toaster.show(t('post_not_found', 'Post not found'), 'warning');
        mutate();
        return;
      }
      // A failed batch can have successful siblings. Never preselect those
      // or the destinations the user happened to post to most recently.
      const retryChannels =
        isDuplicate && post.creationMethod === 'POST0' && post.state === 'ERROR'
          ? integrations
              .filter((i) => i.id === post.integration.id && !i.disabled && !i.inBetweenSteps)
              .map((i) => i.id)
          : undefined;
      const date = !isDuplicate
        ? null
        : (await (await fetch('/posts/find-slot')).json()).date;
      const publishDate = fromUtc(date || data.posts[0].publishDate);
      const ExistingData = !isDuplicate
        ? ExistingDataContextProvider
        : Fragment;
      modal.openModal({
        id: 'add-edit-modal',
        closeOnClickOutside: false,
        removeLayout: true,
        closeOnEscape: false,
        withCloseButton: false,
        fullScreen: true,
        classNames: {
          modal: 'w-[100%] max-w-[1400px] text-textColor',
        },
        children: (
          <ExistingData value={data}>
            <AddEditModal
              selectedChannels={retryChannels}
              {...(isDuplicate
                ? {
                    onlyValues: data.posts.map(
                      ({ image, settings, content }: any) => ({
                        image,
                        settings,
                        content,
                      })
                    ),
                  }
                : {})}
              allIntegrations={integrations.map((p) => ({ ...p }))}
              reopenModal={editPost(post)}
              mutate={mutate}
              integrations={
                isDuplicate
                  ? integrations
                  : integrations
                      .slice(0)
                      .filter((f) => f.id === data.integration)
                      .map((p) => ({
                        ...p,
                        picture: data.integrationPicture,
                      }))
              }
              date={publishDate}
            />
          </ExistingData>
        ),
        size: '80%',
        title: ``,
      });
    },
    [integrations, fetch, modal, mutate, toaster, t]
  );

  const copyDebugJson = useCallback(
    (post: any) => () => {
      modal.openModal({
        title: t('copy_debug_json', 'Copy Debug JSON'),
        closeOnClickOutside: true,
        closeOnEscape: true,
        withCloseButton: true,
        classNames: {
          modal: 'w-[100%] max-w-[500px]',
        },
        children: <DebugJsonModal post={post} />,
      });
    },
    [modal, t]
  );

  const deletePost = useCallback(
    (post: any) => async () => {
      const mobile = post.creationMethod === 'POST0';
      // a finished iPhone post is deleted like a web one, by its own id
      const finishedMobile =
        mobile && !canModifyCalendarPost(post) && canDeleteCalendarPost(post);
      const scheduled = mobile && canModifyCalendarPost(post)
        ? await loadSchedule(fetch, post.id) : null;
      if (mobile && !scheduled && !finishedMobile) {
        toaster.show(t('schedule_not_cancellable', 'This post cannot be canceled from the calendar.'), 'warning');
        mutate();
        return;
      }
      if (
        !(await deleteDialog(
          t(
            'delete_post_text',
            "This removes the post from Post0. It can't be undone."
          ),
          undefined,
          t('delete_post_title', 'Delete this post?'),
          undefined,
          true
        ))
      ) {
        return;
      }

      const response = scheduled
        ? await changeSchedule(fetch, scheduled, { action: 'cancel' })
        : await fetch(
            finishedMobile
              ? `/posts/${post.group}?post=${encodeURIComponent(post.id)}`
              : `/posts/${post.group}`,
            { method: 'DELETE' }
          ).catch(() => null);
      if (!response?.ok) {
        toaster.show(t('post_delete_failed', 'Could not delete the post. Check the calendar and try again.'), 'warning');
        mutate();
        return;
      }

      toaster.show(
        t('post_deleted_successfully', 'Post deleted successfully'),
        'success'
      );

      mutate();
    },
    [toaster, t, fetch, mutate]
  );

  const openStatistics = useCallback(
    (id: string) => () => {
      modal.openModal({
        title: t('post_details', 'Post details'),
        closeOnClickOutside: true,
        closeOnEscape: true,
        withCloseButton: true,
        classNames: {
          modal: 'w-[100%] max-w-[1400px]',
        },
        children: <StatisticsModal postId={id} />,
        size: '80%',
      });
    },
    [modal, t]
  );

  const openMissingRelease = useCallback(
    (id: string) => () => {
      modal.openModal({
        title: t('connect_post', 'Connect Post'),
        closeOnClickOutside: true,
        closeOnEscape: true,
        withCloseButton: true,
        classNames: {
          modal: 'w-[100%] max-w-[800px]',
        },
        children: (
          <MissingReleaseModal postId={id} onSuccess={mutate} />
        ),
        size: '60%',
      });
    },
    [modal, t, mutate]
  );

  const openPost = useCallback(
    (post: Post) => async () => {
      // opened before the request so popup blockers still see the click
      const tab = window.open('', '_blank');
      if (!tab) {
        return;
      }
      tab.opener = null;
      let release = {
        releaseURL: '',
        pending: true,
        unavailable: false,
        reconnect: false,
      };
      try {
        release = await Promise.race([
          fetch(`/posts/${post.id}/release-url`).then((r) => r.json()),
          timer(5000).then(() => release),
        ]);
      } catch (e) {}
      if (release.unavailable) {
        tab.close();
        toaster.show(
          t('post_has_no_public_link', 'This post has no public link'),
          'warning'
        );
        return;
      }
      if (release.reconnect) {
        tab.close();
        toaster.show(
          t(
            'post_link_reconnect_channel',
            'Reconnect this channel to open the post link'
          ),
          'warning'
        );
        return;
      }
      // the platform has not released the post link yet, or the request
      // failed or took too long
      if (release.pending) {
        tab.close();
        toaster.show(
          t(
            'post_link_not_ready',
            'The post link is not available yet, please try again in a minute'
          ),
          'warning'
        );
        return;
      }
      // multi-target posts (several subreddits / communities / channels)
      // join their URLs with commas: open the first one
      tab.location.href = (release.releaseURL || post.releaseURL).split(',')[0];
    },
    [fetch, toaster, t]
  );

  return { editPost, deletePost, copyDebugJson, openStatistics, openMissingRelease, openPost };
};

// A day view slot is a minute of the user's day, on the day in view
const slotDate = (startDate: string, time: number) =>
  newDayjs(startDate)
    .hour(Math.floor(time / 60))
    .minute(time % 60);

// One day view slot. Memoized, so the now line's minute tick doesn't re-render the slots
const DaySlotColumn: FC<{ option: any[]; startDate: string }> = memo(
  ({ option, startDate }) => {
    const calendar = useCalendar();
    return (
      <CalendarContext.Provider
        value={{
          ...calendar,
          integrations: option.flatMap((p) => p.integration),
        }}
      >
        <CalendarColumn getDate={slotDate(startDate, option[0].time)} />
      </CalendarContext.Provider>
    );
  }
);

export const DayView = () => {
  const calendar = useCalendar();
  const { integrations, posts, postDates, startDate } = calendar;

  // Set dayjs locale based on current language
  const currentLanguage = i18next.resolvedLanguage || 'en';
  dayjs.locale(currentLanguage);

  const options = useMemo(() => {
    const day = newDayjs(startDate);
    // a recurring post comes with all its occurrences, only this day's make slots
    const createdPosts = posts
      .filter(
        (post) =>
          postDates.get(post).format('YYYY-MM-DD') === day.format('YYYY-MM-DD')
      )
      .map((post) => {
        const date = postDates.get(post);
        return {
          integration: [
            integrations.find((i) => i.id === post.integration.id)!,
          ],
          image: post?.integration?.picture || '',
          identifier: post?.integration?.providerIdentifier || '',
          id: post?.integration?.id || '',
          name: post?.integration?.name || '',
          time: date.hour() * 60 + date.minute(),
        };
      });
    // posting times are minutes of the UTC day, moved to the clock of the day
    // in view (on a DST change day, the ones before the change are an hour off)
    const offset = day.hour(12).utcOffset();
    return sortBy(
      Object.values(
        groupBy(
          [
            ...createdPosts,
            ...integrations.flatMap((p) =>
              p.time.flatMap((t) => ({
                integration: p,
                identifier: p?.identifier,
                name: p?.name,
                id: p?.id,
                image: p?.picture,
                time: (((t?.time + offset) % 1440) + 1440) % 1440,
              }))
            ),
          ],
          (p: any) => p.time
        )
      ),
      (p) => p[0].time
    );
  }, [integrations, posts, postDates, startDate]);

  // the now line goes right before the first upcoming slot, only on today
  const now = useNow();
  const nowIndex = useMemo(() => {
    if (!options.length || !newDayjs(startDate).isSame(now, 'day')) {
      return -1;
    }
    const upcoming = options.findIndex((option) =>
      slotDate(startDate, option[0].time).isAfter(now)
    );
    return upcoming === -1 ? options.length : upcoming;
  }, [options, startDate, now]);

  return (
    <div className="flex flex-col gap-[10px] flex-1 relative">
      {/* phones let the whole page scroll instead of a box inside it */}
      <div className="absolute start-0 top-0 w-full h-full flex flex-col overflow-auto mobile:static mobile:h-auto mobile:overflow-visible scrollbar scrollbar-thumb-fifth scrollbar-track-newBgColor">
        {options.map((option, index) => (
          <Fragment key={option[0].time}>
            {index === nowIndex && <DayNowLine now={now} />}
            {/* a slot: its time on the left, its posts and the add row beside it */}
            <div className="group/slot flex gap-[16px] mobile:gap-[10px] shrink-0 pb-[8px]">
              <div
                className={clsx(
                  dayGutter,
                  'pt-[10px] text-[13px] text-post0-muted tabular-nums'
                )}
              >
                {slotDate(startDate, option[0].time).format(
                  isUSCitizen() ? 'hh:mm A' : 'LT'
                )}
              </div>
              <div className="flex-1 min-w-0 border-t border-post0-hair pt-[8px]">
                <DaySlotColumn option={option} startDate={startDate} />
              </div>
            </div>
          </Fragment>
        ))}
        {nowIndex === options.length && <DayNowLine now={now} />}
      </div>
    </div>
  );
};
export const WeekView = () => {
  const { startDate, currentHour, openDay } = useCalendar();

  const days = useMemo(() => {
    dayjs.locale(i18next.resolvedLanguage || 'en');
    const weekStart = newDayjs(startDate);
    return Array.from({ length: 7 }, (_, i) => weekStart.add(i, 'day'));
  }, [i18next.resolvedLanguage, startDate]);

  return (
    <div className="flex-1 flex gap-[24px] min-w-0">
      <div className="flex-1 min-w-0 overflow-x-auto">
        {/* seven columns, on phones one day under another like an agenda */}
        <div className="grid grid-cols-7 gap-[10px] min-w-[700px] mobile:grid-cols-1 mobile:min-w-0 mobile:gap-y-[24px]">
          {days.map((day) => {
            const today = day.isSame(currentHour, 'day');
            return (
              <div key={day.format('YYYY-MM-DD')} className="min-w-0 flex flex-col">
                <button
                  type="button"
                  aria-label={day.format('dddd, MMMM D, YYYY')}
                  onClick={() => openDay(day)}
                  className={clsx(
                    'hover:bg-post0-fill focus-visible:ring-2 focus-visible:ring-post0-ink h-[30px] mb-[12px] flex items-center gap-[6px] border-b border-post0-hair text-[12px] font-[600] uppercase tracking-[0.04em]',
                    today ? 'text-post0-ink' : 'text-post0-muted'
                  )}
                >
                  {day.format('ddd')}
                  <span
                    className={clsx(
                      'text-[15px] tracking-normal tabular-nums',
                      today
                        ? 'min-w-[24px] h-[24px] px-[6px] rounded-full bg-post0-ink text-white flex items-center justify-center'
                        : 'text-post0-ink'
                    )}
                  >
                    {day.date()}
                  </span>
                </button>
                <CalendarColumn getDate={day} />
              </div>
            );
          })}
        </div>
      </div>
      <CalendarInspector />
    </div>
  );
};
export const MonthView = () => {
  const { startDate } = useCalendar();

  // Use dayjs to get localized day names
  const weekdays = useMemo(() => {
    const currentLanguage = i18next.resolvedLanguage || 'en';
    dayjs.locale(currentLanguage);

    // Starting from Monday (1) to Sunday (7)
    return Array.from({ length: 7 }, (_, i) =>
      newDayjs()
        .day(i + 1)
        .format('ddd')
    );
  }, [i18next.resolvedLanguage]);

  const calendarDays = useMemo(() => {
    const monthStart = newDayjs(startDate);
    const currentMonth = monthStart.month();

    const startOfMonth = monthStart.startOf('month');

    // Calculate the day offset for Monday (isoWeekday() returns 1 for Monday)
    const startDayOfWeek = startOfMonth.isoWeekday(); // 1 for Monday, 7 for Sunday
    const daysBeforeMonth = startDayOfWeek - 1; // Days to show from the previous month

    // Get the start date (Monday of the first week that includes this month)
    const calendarStartDate = startOfMonth.subtract(daysBeforeMonth, 'day');

    // Create an array to hold the calendar days (6 weeks * 7 days = 42 days max)
    const calendarDays = [];
    let currentDay = calendarStartDate;
    for (let i = 0; i < 42; i++) {
      calendarDays.push({
        day: currentDay,
        // the days around the month are shown quieter
        outside: currentDay.month() !== currentMonth,
      });

      // Move to the next day
      currentDay = currentDay.add(1, 'day');
    }
    return calendarDays;
  }, [startDate]);

  return (
    <div className="flex-1 min-w-0">
      <div className="rounded-[12px] border border-post0-line bg-white overflow-hidden">
        <div className="grid grid-cols-7 border-b border-post0-hair">
          {weekdays.map((name) => (
            <div
              key={name}
              className="h-[34px] ps-[10px] mobile:ps-0 flex items-center mobile:justify-center text-[11px] font-[600] uppercase tracking-[0.04em] text-post0-muted"
            >
              {name}
            </div>
          ))}
        </div>
        {/* the cells are 1px apart on a hairline, which draws the grid */}
        <div className="grid grid-cols-7 gap-px bg-post0-hair auto-rows-[minmax(120px,auto)] mobile:auto-rows-[minmax(92px,auto)]">
          {calendarDays.map((date, index) => (
            <CalendarColumn
              key={index}
              getDate={newDayjs(date.day).endOf('day')}
              randomHour={true}
              muted={date.outside}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

// Nothing to show in a view: an icon, one line and what to do about it
export const CalendarEmpty: FC<{
  icon: ReactNode;
  title: string;
  hint?: string;
  children?: ReactNode;
}> = ({ icon, title, hint, children }) => (
  <div className="flex-1 flex flex-col items-center justify-center gap-[4px] py-[56px] px-[16px] text-center">
    <div className="w-[48px] h-[48px] mb-[10px] rounded-full bg-post0-fill text-post0-ink flex items-center justify-center">
      {icon}
    </div>
    <div className="text-[16px] font-[600]">{title}</div>
    {!!hint && (
      <div className="max-w-[360px] text-[14px] leading-[1.4] text-post0-muted">
        {hint}
      </div>
    )}
    {!!children && <div className="pt-[14px]">{children}</div>}
  </div>
);

// A search that found no posts, with the way out of it. The list view loads
// its posts a page at a time and searches only the page in view, so with more
// pages it says that instead of claiming no post matches.
const NoSearchResults: FC<{
  query: string;
  clear: () => void;
  pageOnly?: boolean;
}> = ({ query, clear, pageOnly }) => {
  const t = useT();
  return (
    <CalendarEmpty
      icon={<SearchIcon />}
      title={
        pageOnly
          ? t('no_posts_match_page', 'No posts on this page match "{{query}}"', {
              query,
              interpolation: { escapeValue: false },
            })
          : t('no_posts_match', 'No posts match "{{query}}"', {
              query,
              interpolation: { escapeValue: false },
            })
      }
      hint={
        pageOnly
          ? t(
              'no_posts_match_page_hint',
              'The search covers the posts on this page. Try another page, or clear the search.'
            )
          : t(
              'no_posts_match_hint',
              'Try another word, or clear the search to see every post.'
            )
      }
    >
      <button
        type="button"
        onClick={clear}
        className={`inline-flex h-[40px] px-[18px] text-[14px] ${pillOutlineClassName}`}
      >
        {t('clear_search', 'Clear search')}
      </button>
    </CalendarEmpty>
  );
};

export const ListView = () => {
  const t = useT();
  const user = useUser();
  const { loading, listPosts, listState, listTotalPages, search, setSearch } =
    useCalendar();
  const emptyMessage =
    listState === 'scheduled'
      ? t('no_upcoming_posts', 'No upcoming posts scheduled')
      : listState === 'draft'
      ? t('no_draft_posts', 'No draft posts')
      : listState === 'published'
      ? t('no_published_posts', 'No published posts')
      : t('no_posts', 'No posts');
  const emptyHint =
    listState === 'scheduled'
      ? t('upcoming_empty_hint', 'Posts you schedule appear here.')
      : listState === 'draft'
      ? t('drafts_empty_hint', 'Drafts you save appear here.')
      : listState === 'published'
      ? t('published_empty_hint', 'Posts that go out appear here.')
      : t('posts_empty_hint', 'Posts you create appear here.');

  // Use shared post actions hook
  const { editPost, deletePost, copyDebugJson, openStatistics, openMissingRelease, openPost } = usePostActions();

  // Group posts by date
  const groupedPosts = useMemo(() => {
    const groups: { [key: string]: any[] } = {};
    listPosts.forEach((post) => {
      const dateKey = fromUtc(post.publishDate).format('YYYY-MM-DD');
      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }
      groups[dateKey].push(post);
    });
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
  }, [listPosts]);

  if (loading) {
    return (
      <div className="flex flex-col flex-1 gap-[10px]">
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className="h-[72px] rounded-[12px]" />
        ))}
      </div>
    );
  }

  if (listPosts.length === 0) {
    if (search.trim()) {
      return (
        <NoSearchResults
          query={search.trim()}
          clear={() => setSearch('')}
          pageOnly={listTotalPages > 1}
        />
      );
    }
    return (
      <CalendarEmpty
        icon={<CalendarIcon />}
        title={emptyMessage}
        hint={emptyHint}
      >
        <NewPost secondary />
      </CalendarEmpty>
    );
  }

  return (
    <div className="flex flex-col gap-[10px] flex-1 relative">
      {/* phones let the whole page scroll instead of a box inside it */}
      <div className="absolute start-0 top-0 w-full h-full flex flex-col overflow-auto mobile:static mobile:h-auto mobile:overflow-visible scrollbar scrollbar-thumb-fifth scrollbar-track-newBgColor">
        {groupedPosts.map(([dateKey, datePosts]) => (
          <Fragment key={dateKey}>
            <div className="text-start text-[13px] min-h-[21px] text-post0-muted font-[600] mt-[10px] mb-[8px]">
              {newDayjs(dateKey).format(isUSCitizen() ? 'dddd, MMMM D, YYYY' : 'dddd, D MMMM YYYY')}
            </div>
            <div className="flex flex-col gap-[8px] mb-[20px]">
              {datePosts.map((post) => (
                <CalendarItem
                  key={post.id}
                  isBeforeNow={false}
                  date={fromUtc(post.publishDate)}
                  statistics={openStatistics(post.id)}
                  missingRelease={openMissingRelease(post.id)}
                  openPost={openPost(post)}
                  editPost={editPost(post, false)}
                  duplicatePost={editPost(post, true)}
                  copyDebugJson={user?.isSuperAdmin ? copyDebugJson(post) : undefined}
                  post={post}
                  deletePost={deletePost(post)}
                  showTime={true}
                />
              ))}
            </div>
          </Fragment>
        ))}
      </div>
    </div>
  );
};

export const Calendar = () => {
  const t = useT();
  const { display, loading, loadError, posts, search, setSearch, reloadCalendarView } =
    useCalendar();
  const query = search.trim();
  if (loadError) {
    return (
      <CalendarEmpty
        icon={<ResetIcon />}
        title={t('posts_load_failed', "Your posts didn't load")}
        hint={t(
          'posts_load_failed_hint',
          'Check your connection and try again. Nothing was changed.'
        )}
      >
        <button
          type="button"
          onClick={() => reloadCalendarView()}
          className={`inline-flex h-[40px] px-[18px] text-[14px] ${pillOutlineClassName}`}
        >
          {t('try_again', 'Try again')}
        </button>
      </CalendarEmpty>
    );
  }
  // the list view shows its own empty state
  if (display !== 'list' && query && !loading && !posts.length) {
    return <NoSearchResults query={query} clear={() => setSearch('')} />;
  }
  return (
    <>
      {display === 'list' ? (
        <ListView />
      ) : display === 'day' ? (
        <DayView />
      ) : display === 'week' ? (
        <WeekView />
      ) : (
        <MonthView />
      )}
    </>
  );
};
export const CalendarColumn: FC<{
  getDate: dayjs.Dayjs;
  randomHour?: boolean;
  // a month cell of the days around the month
  muted?: boolean;
}> = memo((props) => {
  const t = useT();

  const { getDate, randomHour, muted } = props;
  const user = useUser();
  const {
    integrations,
    selectedChannels,
    posts,
    postDates,
    changeDate,
    openDay,
    display,
    reloadCalendarView,
    sets,
    signature,
    loading,
    currentHour,
  } = useCalendar();
  const modal = useModals();
  const fetch = useFetch();
  const toaster = useToaster();

  // Use shared post actions hook
  const { editPost, deletePost, copyDebugJson, openStatistics, openMissingRelease, openPost } = usePostActions();
  const postList = useMemo(() => {
    if (display === 'week') {
      const start = getDate.startOf('day').valueOf();
      const end = getDate.endOf('day').valueOf();
      return sortBy(
        posts.filter((post) => {
          const time = postDates.get(post).valueOf();
          return time >= start && time < end;
        }),
        (post) => postDates.get(post).valueOf()
      );
    }
    const format = display === 'day' ? 'YYYY-MM-DD HH:mm' : 'DD/MM/YYYY';
    const cell = getDate.format(format);
    return posts.filter(
      (post) => postDates.get(post).format(format) === cell
    );
  }, [posts, postDates, display, getDate]);
  const options = useCalendarViewOptions();
  // a post sent to several channels at the same time is one item
  const entries = useMemo(() => {
    if (display === 'day' || !options.group) {
      return postList.map((post) => [post]);
    }
    const byGroup = new Map<string, typeof postList>();
    for (const post of postList) {
      // posts saved together for several channels share a batch (web) or
      // a group (phone and agents)
      const key = `${post.batchId || post.group}|${postDates.get(post).valueOf()}`;
      byGroup.set(key, [...(byGroup.get(key) || []), post]);
    }
    return [...byGroup.values()];
  }, [postList, postDates, display, options.group]);
  const [showAll, setShowAll] = useState(false);
  const showAllFunc = useCallback(() => {
    setShowAll(true);
  }, []);
  const showLessFunc = useCallback(() => {
    setShowAll(false);
  }, []);
  const list = useMemo(() => {
    if (showAll) {
      return entries;
    }
    return entries.slice(0, 3);
  }, [entries, showAll]);

  // currentHour comes from one shared clock, so passed hours get blocked
  // while the calendar stays open. A week column is a whole day.
  const isBeforeNow = useMemo(
    () =>
      getDate.endOf(display === 'week' ? 'day' : 'hour').isBefore(currentHour),
    [getDate, currentHour, display]
  );

  const [{ canDrop }, drop] = useDrop(() => ({
    accept: 'post',
    drop: async (item: any) => {
      if (isBeforeNow) return;

      // a grouped item moves every channel's post with it
      const ids: string[] = item.ids || [item.id];
      // Find the post to check its state: a group asks before moving when
      // any of its posts was already published
      const rows = posts.filter((p) => ids.includes(p.id));
      const post = rows.find((p) => p.state === 'PUBLISHED') || rows[0];
      // a week column or a month cell is a whole day, the post keeps its
      // time of day
      const time =
        post && (display === 'week' || display === 'month')
          ? postDates.get(post)
          : undefined;
      // the current hour's slot starts in the past: the post moves to a
      // little from now instead of going out right away
      const date = time
        ? getDate.hour(time.hour()).minute(time.minute())
        : getDate.isBefore(newDayjs())
        ? newDayjs().add(10, 'minute')
        : getDate;
      if (time && date.isBefore(newDayjs())) {
        toaster.show(
          t('date_passed', 'This time has already passed'),
          'warning'
        );
        return;
      }
      if (post?.creationMethod === 'POST0') {
        let failed = false;
        for (const id of ids) {
          const row = posts.find((p) => p.id === id);
          const scheduled = row && canModifyCalendarPost(row)
            ? await loadSchedule(fetch, id) : null;
          const result = scheduled && await changeSchedule(fetch, scheduled, {
            action: 'save', content: scheduled.content, publishTime: date.valueOf(),
          });
          failed = failed || (!result?.ok && result?.status !== 402);
        }
        reloadCalendarView();
        if (failed) {
          toaster.show(t('post_move_failed', 'Could not move the post. Check the calendar and try again.'), 'warning');
        }
        return;
      }
      let action: 'schedule' | 'update' = 'schedule';

      // Check if post is already published or queued in the past
      if (
        post &&
        (post.state === 'PUBLISHED' ||
          (post.state === 'QUEUE' && dayjs().isAfter(dayjs.utc(post.publishDate))))
      ) {
        const whatToDo = await new Promise<'schedule' | 'update' | 'cancel'>(
          (resolve) => {
            modal.openModal({
              title: t('what_do_you_want_to_do', 'What do you want to do?'),
              children: (
                <div className="flex flex-col">
                  <div className="text-[20px] mb-[20px]">
                    {t(
                      'post_already_published_republish_warning',
                      'This post was already published. Republishing will publish it again to'
                    )}{' '}
                    {post.integration?.name}{' '}
                    {t('republish_at', 'at')} {date.format('DD/MM/YYYY HH:mm')}.
                    {(!!item.interval || !!post.intervalInDays) && (
                      <div className="mt-[10px]">
                        {t(
                          'republish_recurring_note',
                          'This is a recurring post: your changes apply to all future recurrences starting now.'
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex w-full gap-[10px]">
                    <div className="flex-1 flex">
                      <Button
                        type="button"
                        className="flex-1"
                        onClick={() => {
                          modal.closeAll();
                          resolve('update');
                        }}
                      >
                        {t('just_update_post_details', 'Just update the post details')}
                      </Button>
                    </div>
                    <div className="flex-1 flex">
                      <Button
                        type="button"
                        className="flex-1"
                        onClick={() => {
                          modal.closeAll();
                          resolve('schedule');
                        }}
                      >
                        {t('reschedule_post', 'Reschedule the post')}
                      </Button>
                    </div>
                  </div>
                </div>
              ),
              onClose: () => resolve('cancel'),
            });
          }
        );

        if (whatToDo === 'cancel') {
          return;
        }
        action = whatToDo;
      }

      if (!item.interval) {
        ids.forEach((id) => changeDate(id, date));
      }
      let response: Response | null = null;
      for (const id of ids) {
        response = await fetch(`/posts/${id}/date`, {
          method: 'PUT',
          body: JSON.stringify({
            date: date.utc().format('YYYY-MM-DDTHH:mm:ss'),
            action,
            // published posts always confirm via the modal before reaching here;
            // for QUEUE posts the flag is a no-op on the server
            ...(action === 'schedule' ? { republish: true } : {}),
          }),
        }).catch(() => null);
        if (!response?.ok) break;
      }
      if (!response?.ok) {
        reloadCalendarView();
        if (response?.status !== 402) {
          toaster.show(t('post_move_failed', 'Could not move the post. Check the calendar and try again.'), 'warning');
        }
        return;
      }
      toaster.show(t('post_moved_to', 'Post moved to {{date}}', { date: date.format('MMM D, HH:mm') }), 'success');
      if (item.interval || action === 'schedule') reloadCalendarView();
    },
    collect: (monitor) => ({
      canDrop: isBeforeNow ? false : !!monitor.canDrop() && !!monitor.isOver(),
    }),
  }), [posts, postDates, display, isBeforeNow]);

  const addModal = useCallback(async () => {
    const set: any = !sets.length
      ? undefined
      : await new Promise((resolve) => {
          modal.openModal({
            title: t('select_set', 'Select a Set'),
            closeOnClickOutside: true,
            askClose: false,
            closeOnEscape: true,
            withCloseButton: true,
            onClose: () => resolve('exit'),
            children: (
              <SetSelectionModal
                sets={sets}
                onSelect={(selectedSet) => {
                  resolve(selectedSet);
                  modal.closeAll();
                }}
                onContinueWithoutSet={() => {
                  resolve(undefined);
                  modal.closeAll();
                }}
              />
            ),
          });
        });

    if (set === 'exit') return;

    modal.openModal({
      id: 'add-edit-modal',
      closeOnClickOutside: false,
      removeLayout: true,
      closeOnEscape: false,
      withCloseButton: false,
      fullScreen: true,
      classNames: {
        modal: 'w-[100%] max-w-[1400px] text-textColor',
      },
      children: (
        <AddEditModal
          selectedChannels={!set && selectedChannels?.length ? selectedChannels : undefined}
          allIntegrations={integrations.map((p) => ({
            ...p,
          }))}
          integrations={integrations.slice(0).map((p) => ({
            ...p,
          }))}
          mutate={reloadCalendarView}
          {...(signature?.id && !set
            ? {
                onlyValues: [
                  {
                    content: '\n' + signature.content,
                  },
                ],
              }
            : {})}
          date={
            // a month cell or week column is a whole day: today starts a
            // little from now, other days at 9 AM
            randomHour || display === 'week'
              ? getDate.isSame(newDayjs(), 'day')
                ? newDayjs().add(10, 'minute')
                : getDate.hour(9).startOf('hour')
              : getDate.format('YYYY-MM-DDTHH:mm:ss') ===
                newDayjs().startOf('hour').format('YYYY-MM-DDTHH:mm:ss')
              ? newDayjs().add(10, 'minute')
              : getDate
          }
          {...(set?.content ? { set: JSON.parse(set.content) } : {})}
          reopenModal={() => ({})}
        />
      ),
      size: '80%',
    });
  }, [integrations, getDate, sets, signature, display, selectedChannels]);

  const addProvider = useAddProvider(reloadCalendarView);
  const add = integrations.length ? addModal : addProvider;

  // a grouped post opens its group in the editor. Posts made on the phone
  // are edited one channel at a time, so their group opens the day instead.
  const openEntry = (entry: typeof postList) =>
    entry.length > 1 && entry[0].creationMethod === 'POST0'
      ? () => openDay(getDate)
      : editPost(entry[0], false);

  const moreButton = entries.length > 3 && (
    <button
      type="button"
      onClick={showAll ? showLessFunc : showAllFunc}
      className="self-start text-start text-[12px] font-[600] text-post0-muted hover:text-post0-ink mobile:flex mobile:items-center mobile:min-h-[40px] mobile:min-w-[40px]"
    >
      {showAll ? (
        t('show_less', '- Show less')
      ) : (
        <>
          +{entries.length - 3}
          <span className={clsx(display === 'month' && 'mobile:hidden')}>
            {' '}
            {t('more', 'more')}
          </span>
        </>
      )}
    </button>
  );

  if (display === 'week') {
    return (
      <div
        ref={drop as any}
        className={clsx(
          'flex-1 flex flex-col gap-[16px] mobile:gap-[10px] min-h-[56px] rounded-[16px] transition-shadow',
          canDrop && 'ring-2 ring-post0-ink ring-offset-4 ring-offset-post0-canvas'
        )}
      >
        {/* the posts are on their way, not missing */}
        {loading &&
          !postList.length &&
          [0, 1].map((card) => (
            <Skeleton
              key={card}
              className="w-full aspect-[3/4] rounded-[14px] mobile:aspect-auto mobile:h-[107px]"
            />
          ))}
        {list.map((entry) => (
          <PosterItem
            key={entry[0].id}
            posts={entry}
            options={options}
            date={getDate}
            editPost={openEntry(entry)}
          />
        ))}
        {moreButton}
        {/* the same add tile on every day still to come */}
        {!isBeforeNow && !loading && (
          <button
            type="button"
            onClick={add}
            aria-label={t('add_post_here', 'Add post')}
            className="w-full h-[56px] shrink-0 rounded-[14px] border border-dashed border-post0-hair-strong text-post0-muted flex items-center justify-center gap-[6px] transition-colors hover:bg-post0-hover hover:text-post0-ink outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
          >
            <PlusIcon size={16} />
            <span className="hidden mobile:inline text-[13px]">
              {t('add_post_here', 'Add post')}
            </span>
          </button>
        )}
        {isBeforeNow && !loading && !postList.length && (
          <div className="hidden mobile:block text-[13px] text-post0-muted">
            {t('no_posts', 'No posts')}
          </div>
        )}
      </div>
    );
  }

  if (display === 'month') {
    const today = getDate.isSame(currentHour, 'day');
    return (
      <div
        ref={drop as any}
        className={clsx(
          'group/cell relative min-w-0 flex flex-col gap-[4px] p-[6px] mobile:p-[3px]',
          muted ? 'bg-post0-canvas' : 'bg-white',
          canDrop && 'ring-2 ring-inset ring-post0-ink'
        )}
      >
        <div className="flex items-center justify-between mobile:justify-center">
          <button
            type="button"
            aria-label={getDate.format('dddd, MMMM D, YYYY')}
            onClick={() => openDay(getDate)}
            className={clsx(
              'hover:ring-1 hover:ring-post0-ink focus-visible:ring-2 focus-visible:ring-post0-ink h-[24px] min-w-[24px] px-[6px] rounded-full flex items-center justify-center text-[12.5px] tabular-nums',
              today
                ? 'bg-post0-ink text-white font-[600]'
                : muted
                ? 'text-post0-muted'
                : 'text-post0-ink'
            )}
          >
            {getDate.date()}
          </button>
          {!isBeforeNow && (
            <button
              type="button"
              onClick={add}
              aria-label={t('add_post_here', 'Add post')}
              className="mobile:hidden w-[24px] h-[24px] rounded-full flex items-center justify-center text-post0-muted opacity-0 group-hover/cell:opacity-100 focus-visible:opacity-100 hover:bg-post0-fill hover:text-post0-ink outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
            >
              <PlusIcon size={14} />
            </button>
          )}
        </div>
        {loading && !postList.length && getDate.date() % 3 !== 0 && (
          <Skeleton className="h-[36px] rounded-[10px]" />
        )}
        {list.map((entry) => (
          <MonthChip
            key={entry[0].id}
            posts={entry}
            options={options}
            date={getDate}
            editPost={openEntry(entry)}
          />
        ))}
        {moreButton}
        {/* the free part of the cell adds a post */}
        <div
          className={clsx(
            'flex-1 min-h-[12px]',
            !isBeforeNow && 'cursor-pointer'
          )}
          onClick={isBeforeNow ? undefined : add}
        />
      </div>
    );
  }

  // day: one slot of the day, its posts and an add row
  return (
    <div
      ref={drop as any}
      className={clsx(
        'flex flex-col gap-[8px] w-full min-w-0 rounded-[12px] transition-shadow',
        canDrop && 'ring-2 ring-post0-ink ring-offset-2 ring-offset-post0-canvas',
        loading && 'animate-pulse'
      )}
    >
      {list.map(([post]) => (
        <CalendarItem
          key={post.id}
          isBeforeNow={isBeforeNow}
          date={getDate}
          statistics={openStatistics(post.id)}
          missingRelease={openMissingRelease(post.id)}
          openPost={openPost(post)}
          editPost={editPost(post, false)}
          duplicatePost={editPost(post, true)}
          copyDebugJson={user?.isSuperAdmin ? copyDebugJson(post) : undefined}
          post={post}
          deletePost={deletePost(post)}
        />
      ))}
      {moreButton}
      {!isBeforeNow && (
        <button
          type="button"
          onClick={add}
          className={clsx(
            'w-full h-[40px] shrink-0 rounded-[10px] px-[12px] flex items-center gap-[8px] text-[13px] text-start text-post0-muted transition-colors hover:bg-post0-hover hover:text-post0-ink outline-none focus-visible:ring-2 focus-visible:ring-post0-ink',
            // a slot with posts shows the row on hover, an empty one always on phones
            postList.length
              ? 'opacity-0 group-hover/slot:opacity-100 focus-visible:opacity-100 mobile:hidden'
              : 'opacity-0 group-hover/slot:opacity-100 focus-visible:opacity-100 mobile:opacity-100'
          )}
        >
          <PlusIcon size={14} />
          {t('add_post_at', 'Add post at {{time}}', {
            time: getDate.format(isUSCitizen() ? 'h:mm A' : 'HH:mm'),
          })}
        </button>
      )}
    </div>
  );
});

type ItemAction = {
  label: string;
  onClick: () => void;
  icon: ReactNode;
  destructive?: boolean;
};

// A post of the day view and the list: who posts it, its status and what it says
const CalendarItem: FC<{
  date: dayjs.Dayjs;
  isBeforeNow: boolean;
  editPost: () => void;
  duplicatePost: () => void;
  copyDebugJson?: () => void;
  deletePost: () => void;
  statistics: () => void;
  missingRelease?: () => void;
  openPost: () => void;
  showTime?: boolean;
  post: Post & {
    integration: Integration;
    tags: {
      tag: Tags;
    }[];
  };
}> = memo((props) => {
  const t = useT();
  const {
    editPost,
    statistics,
    duplicatePost,
    copyDebugJson,
    post,
    date,
    isBeforeNow,
    deletePost,
    showTime,
    missingRelease,
    openPost,
  } = props;
  const { publicationNow } = useCalendar();
  const { disableXAnalytics } = useVariables();
  const user = useUser();
  const showCreationMethodBadge =
    user?.impersonate &&
    post.creationMethod &&
    post.creationMethod !== 'UNKNOWN';
  const publicationStatus = getPublicationStatus(post, publicationNow);
  const publicationStatusLabel = t(
    publicationStatus.translationKey,
    publicationStatus.label
  );
  const preview = useCallback(() => {
    window.open(`/p/` + post.id + '?share=true', '_blank');
  }, [post]);
  const [{ opacity }, dragRef] = useDrag(
    () => ({
      type: 'post',
      canDrag: canModifyCalendarPost(post),
      item: {
        id: post.id,
        interval: !!post.intervalInDays,
        date,
      },
      collect: (monitor) => ({
        opacity: monitor.isDragging() ? 0 : 1,
      }),
    }),
    [post, date]
  );
  const tags = post.tags || [];

  // the quick actions float over the card's corner on hover
  const actions: ItemAction[] = [
    ...(copyDebugJson
      ? [
          {
            label: t('copy_debug_json', 'Copy Debug JSON'),
            onClick: copyDebugJson,
            icon: <CopyDebug />,
          },
        ]
      : []),
    ...((post.state === 'PUBLISHED' || post.state === 'ERROR') &&
    !post.intervalInDays &&
    post.releaseURL?.startsWith('http')
      ? [
          {
            label: t('open_post', 'Open Post'),
            onClick: openPost,
            icon: <OpenPost />,
          },
        ]
      : []),
    ...(((post.integration.providerIdentifier === 'x' && disableXAnalytics) ||
    !post.releaseId
      ? []
      : post.releaseId === 'missing'
      ? missingRelease
        ? [
            {
              label: t('post_details', 'Post details'),
              onClick: missingRelease,
              icon: <Statistics />,
            },
          ]
        : []
      : [
          {
            label: t('post_details', 'Post details'),
            onClick: statistics,
            icon: <Statistics />,
          },
        ]) as ItemAction[]),
    {
      label: t('preview_post', 'Preview Post'),
      onClick: preview,
      icon: <Preview />,
    },
    {
      label: t('duplicate_post', 'Duplicate Post'),
      onClick: duplicatePost,
      icon: <Duplicate />,
    },
    ...(canDeleteCalendarPost(post)
      ? [{
          label: t('delete_post', 'Delete Post'),
          onClick: deletePost,
          icon: <DeletePost />,
          destructive: true,
        }]
      : []),
  ];

  return (
    <div
      // @ts-ignore
      ref={dragRef}
      className="group relative w-full"
      style={{
        opacity,
      }}
    >
      {showCreationMethodBadge && (
        <div className="absolute -bottom-[4px] -right-[4px] z-10">
          <CreationMethodBadge
            creationMethod={post.creationMethod}
            ringColor="var(--new-bgColor)"
          />
        </div>
      )}
      <div className="absolute top-[8px] end-[8px] z-[17] hidden group-hover:flex items-center gap-[10px] h-[28px] px-[10px] rounded-full bg-white border border-post0-line text-post0-muted shadow-[0_1px_2px_rgba(36,43,46,0.08)]">
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            aria-label={action.label}
            onClick={action.onClick}
            className={clsx(
              'flex items-center outline-none focus-visible:ring-2 focus-visible:ring-post0-ink rounded-[4px]',
              action.destructive
                ? 'hover:text-post0-accent'
                : 'hover:text-post0-ink'
            )}
          >
            {action.icon}
          </button>
        ))}
      </div>
      <div
        onClick={editPost}
        className="w-full flex items-center gap-[12px] p-[10px] rounded-[12px] bg-white border border-post0-line cursor-pointer transition-colors hover:bg-post0-hover"
      >
        {/* past posts grey out the avatar only: the platform icon keeps its
            brand colours, and sits beside the avatar so a wide icon fits */}
        <div className="relative shrink-0 w-[48px] h-[48px] me-[6px]">
          <img
            className={clsx(
              'w-[48px] h-[48px] rounded-full object-cover',
              isBeforeNow && 'grayscale'
            )}
            src={post.integration.picture! || '/no-picture.jpg'}
          />
          <PlatformIcon
            identifier={post.integration?.providerIdentifier}
            size={20}
            className="absolute z-10 -bottom-[4px] -end-[8px]"
            tileClassName="border border-fifth"
          />
        </div>
        <div className="flex-1 min-w-0 flex flex-col gap-[4px]">
          <div className="flex items-center gap-[8px] min-w-0">
            <StatusChip
              status={publicationStatus}
              label={publicationStatusLabel}
              ariaLabel={`${t(
                'publication_status',
                'Publication status'
              )}: ${publicationStatusLabel}`}
              tooltip={
                publicationStatus.tone === 'danger'
                  ? post.error ||
                    t(
                      'post_publish_error',
                      'An error occurred while publishing this post'
                    )
                  : undefined
              }
            />
            {!!tags.length && (
              <span className="min-w-0 flex items-center gap-[4px] text-[12px] text-post0-muted">
                <span
                  className="w-[6px] h-[6px] shrink-0 rounded-full bg-post0-muted"
                  style={{ backgroundColor: tags[0]?.tag?.color }}
                />
                <span className="truncate">
                  {tags.map((p) => p.tag.name).join(', ')}
                </span>
              </span>
            )}
          </div>
          <div className="line-clamp-1 break-words text-start text-[14px] text-post0-ink">
            {stripHtmlValidation('none', post.content, false, true, false) ||
              t('no_content', 'no content')}
          </div>
        </div>
        {showTime && (
          <div className="text-post0-muted text-[12.5px] whitespace-nowrap tabular-nums group-hover:invisible">
            {fromUtc(post.publishDate).format(isUSCitizen() ? 'hh:mm A' : 'HH:mm')}
          </div>
        )}
      </div>
    </div>
  );
});

// A status as its dot and name; a failed one is the only red chip
const StatusChip: FC<{
  status: PublicationStatus;
  label: string;
  ariaLabel?: string;
  tooltip?: string;
}> = ({ status, label, ariaLabel, tooltip }) => (
  <span
    className={clsx(
      'inline-flex max-w-full shrink-0 items-center gap-[6px] h-[22px] px-[9px] rounded-full text-[12px] font-[600]',
      status.tone === 'danger'
        ? 'bg-[rgba(209,51,61,0.08)] text-post0-accent'
        : 'bg-post0-fill text-post0-ink'
    )}
    aria-label={ariaLabel}
    {...(tooltip
      ? {
          'data-tooltip-id': 'tooltip',
          'data-tooltip-class-name': '!max-w-[400px] break-words',
          'data-tooltip-content': tooltip,
        }
      : {})}
  >
    <span
      className={clsx(
        'w-[6px] h-[6px] shrink-0 rounded-full',
        publicationToneDot[status.tone]
      )}
      aria-hidden="true"
    />
    <span className="truncate">{label}</span>
  </span>
);

type CalendarPost = Post & {
  integration: Integration;
  tags: {
    tag: Tags;
  }[];
};

const postMedia = (post: CalendarPost): { id: string; path: string }[] => {
  try {
    return JSON.parse(post.image || '[]');
  } catch (e) {
    return [];
  }
};

const postText = (post: CalendarPost) =>
  stripHtmlValidation('none', post.content, false, true, false);

// Calendar cards show a still of each video. Loading the video itself makes
// the browser buffer a few seconds of a full-resolution file per card, so
// stills come from Cloudflare's frame extraction on the bucket's domain and
// the duration from the MP4 header alone.

// A still (about 30 KB) of the frame at 0.1s, served by Cloudflare Media
// Transformations on the bucket's own domain. Undefined when the file is not
// on that bucket, such as local storage.
const videoFrameUrl = (
  path: string,
  bucketUrl: string,
  width = 480
): string | undefined => {
  if (!bucketUrl) {
    return undefined;
  }
  let bucket: URL;
  let file: URL;
  try {
    bucket = new URL(bucketUrl);
    file = new URL(path);
  } catch {
    return undefined;
  }
  if (file.origin !== bucket.origin) {
    return undefined;
  }
  return `${bucket.origin}/cdn-cgi/media/mode=frame,time=0.1s,width=${width}/${file.href}`;
};

// Enough for the moov box of a faststart MP4, which our uploads are.
const HEADER_BYTES = 128 * 1024;

const box = (view: DataView, offset: number) => ({
  size: view.getUint32(offset),
  type: String.fromCharCode(
    view.getUint8(offset + 4),
    view.getUint8(offset + 5),
    view.getUint8(offset + 6),
    view.getUint8(offset + 7)
  ),
});

// The duration in seconds from an MP4's mvhd box, or undefined when the
// header is not within the first bytes (moov at the end of the file).
const mp4Duration = (buffer: ArrayBuffer): number | undefined => {
  const view = new DataView(buffer);
  const find = (type: string, start: number, end: number) => {
    let offset = start;
    while (offset + 8 <= end) {
      const current = box(view, offset);
      if (current.size < 8) {
        return undefined;
      }
      if (current.type === type) {
        return { start: offset + 8, end: offset + current.size };
      }
      offset += current.size;
    }
    return undefined;
  };
  const moov = find('moov', 0, view.byteLength);
  if (!moov || moov.end > view.byteLength) {
    return undefined;
  }
  const mvhd = find('mvhd', moov.start, moov.end);
  if (!mvhd) {
    return undefined;
  }
  const version = view.getUint8(mvhd.start);
  const timescale =
    version === 1
      ? view.getUint32(mvhd.start + 20)
      : view.getUint32(mvhd.start + 12);
  const duration =
    version === 1
      ? Number(view.getBigUint64(mvhd.start + 24))
      : view.getUint32(mvhd.start + 16);
  return timescale ? duration / timescale : undefined;
};

// One request per file however many cards show it.
const durations = new Map<string, Promise<number | undefined>>();

const videoDuration = (url: string) => {
  if (!durations.has(url)) {
    durations.set(
      url,
      fetch(url, { headers: { Range: `bytes=0-${HEADER_BYTES - 1}` } })
        .then((res) => (res.ok ? res.arrayBuffer() : undefined))
        .then((buffer) => (buffer ? mp4Duration(buffer) : undefined))
        .catch(() => undefined)
    );
  }
  return durations.get(url)!;
};

// a still of the video, falling back to the video itself where the bucket
// can't serve one (local storage, frame extraction off, files over its limit)
const PostVideo: FC<{
  path: string;
  onDuration?: (duration: number) => void;
}> = ({ path, onDuration }) => {
  const { cloudflareUrl } = useVariables();
  const frame = videoFrameUrl(path, cloudflareUrl);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!frame || failed || !onDuration) {
      return;
    }
    let active = true;
    videoDuration(path).then(
      (duration) => active && duration && onDuration(duration)
    );
    return () => {
      active = false;
    };
  }, [path, frame, failed, onDuration]);
  if (frame && !failed) {
    return (
      <img
        src={frame}
        className="absolute inset-0 w-full h-full object-cover"
        loading="lazy"
        decoding="async"
        alt=""
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <video
      src={path + '#t=0.1'}
      className="absolute inset-0 w-full h-full object-cover"
      preload="metadata"
      muted
      playsInline
      onLoadedMetadata={(e) =>
        Number.isFinite(e.currentTarget.duration) &&
        onDuration?.(e.currentTarget.duration)
      }
    />
  );
};

// the first media of a post filling its box, or its text on a white card
const PostMedia: FC<{
  post: CalendarPost;
  // shows the text even when the post has media
  hideMedia?: boolean;
  onDuration?: (duration: number) => void;
  textClassName?: string;
}> = ({ post, hideMedia, onDuration, textClassName }) => {
  const mediaDirectory = useMediaDirectory();
  const first = hideMedia ? undefined : postMedia(post)[0];
  if (!first) {
    return (
      <div
        className={clsx(
          'absolute inset-0 bg-white border border-post0-line rounded-[inherit] text-post0-ink whitespace-pre-wrap break-words overflow-hidden',
          textClassName
        )}
      >
        {postText(post)}
      </div>
    );
  }
  if (isVideo(first.path)) {
    return (
      <PostVideo
        path={mediaDirectory.set(first.path)}
        onDuration={onDuration}
      />
    );
  }
  return (
    <img
      src={mediaDirectory.set(first.path)}
      className="absolute inset-0 w-full h-full object-cover"
      alt=""
    />
  );
};

const PostStatusMark: FC<{ state: State }> = ({ state }) => {
  if (state !== 'PUBLISHED' && state !== 'ERROR') {
    return null;
  }
  return (
    <span
      className={clsx(
        'absolute top-[8px] end-[8px] w-[18px] h-[18px] rounded-full bg-white flex items-center justify-center text-[11px] font-[700] shadow-[0_1px_2px_rgba(0,0,0,0.15)]',
        state === 'PUBLISHED' ? 'text-post0-green-ink' : 'text-post0-accent'
      )}
    >
      {state === 'PUBLISHED' ? (
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path
            d="M2 5.2l2 2 4-4.4"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        '!'
      )}
    </span>
  );
};

const postTime = (post: CalendarPost) =>
  fromUtc(post.publishDate).format(isUSCitizen() ? 'h:mm A' : 'HH:mm');

// the shortest time that still tells the hour: 9 AM, 9:30 AM
const postTimeShort = (post: CalendarPost) => {
  const date = fromUtc(post.publishDate);
  return date.format(
    isUSCitizen() ? (date.minute() ? 'h:mm A' : 'h A') : 'HH:mm'
  );
};

// The posts of one calendar item share a status: a failure shows first
const entryStatus = (posts: CalendarPost[], now: number) => {
  const statuses = posts.map((post) => getPublicationStatus(post, now));
  return statuses.find((status) => status.tone === 'danger') || statuses[0];
};

const entryChannels = (posts: CalendarPost[]) =>
  uniqBy(posts, (post) => post.integration.name)
    .map((post) => post.integration.name)
    .join(', ');

// Each channel's platform icon with its profile photo beside it. Platforms
// don't allow anything on top of their icons (see CLAUDE.md), so the photo
// never overlaps one. A photo shared by several channels shows once, after
// the last of them. Past `max` channels the rest are a "+N".
const ChannelIcons: FC<{
  posts: CalendarPost[];
  photo: boolean;
  max: number;
  onMedia?: boolean;
  className?: string;
}> = ({ posts, photo, max, onMedia, className }) => {
  const shown =
    posts.length > max ? posts.slice(0, Math.max(1, max - 1)) : posts;
  const rest = posts.length - shown.length;
  const ring = onMedia ? 'shadow-[0_0_0_1.5px_white]' : undefined;
  return (
    <span className={clsx('flex items-center gap-[3px] shrink-0', className)}>
      {shown.map((post, index) => (
        <span key={post.id} className="flex items-end gap-[2px] shrink-0">
          <PlatformIcon
            identifier={post.integration.providerIdentifier}
            size={20}
            tileClassName={ring}
          />
          {photo &&
            !shown
              .slice(index + 1)
              .some((next) => next.integration.picture === post.integration.picture) && (
              <ImageWithFallback
                fallbackSrc="/no-picture.jpg"
                src={post.integration.picture || '/no-picture.jpg'}
                alt={post.integration.name}
                width={16}
                height={16}
                className={clsx(
                  'w-[16px] h-[16px] shrink-0 rounded-full object-cover',
                  onMedia && 'shadow-[0_0_0_1.5px_white]'
                )}
              />
            )}
        </span>
      ))}
      {rest > 0 && (
        <span className="h-[20px] min-w-[24px] px-[4px] rounded-[6px] bg-white text-[11px] font-[600] text-post0-muted flex items-center justify-center shadow-[0_0_0_1px_var(--post0-hair-strong)] tabular-nums">
          +{rest}
        </span>
      )}
    </span>
  );
};

// How many channels a grouped post goes to, on its corner
const ChannelCount: FC<{ count: number }> = ({ count }) =>
  count > 1 ? (
    <span className="absolute -top-[5px] -end-[5px] min-w-[16px] h-[16px] px-[4px] rounded-full bg-post0-ink text-white text-[10px] font-[700] tabular-nums flex items-center justify-center shadow-[0_0_0_1.5px_white]">
      {count}
    </span>
  ) : null;

const useEntryDrag = (posts: CalendarPost[], date: dayjs.Dayjs) =>
  useDrag(
    () => ({
      type: 'post',
      canDrag: posts.every((post) => canModifyCalendarPost(post)),
      item: {
        id: posts[0].id,
        ids: posts.map((post) => post.id),
        interval: !!posts[0].intervalInDays,
        date,
      },
      collect: (monitor) => ({
        opacity: monitor.isDragging() ? 0 : 1,
      }),
    }),
    [posts, date]
  );

// A post in the month grid: its media, its channels and time, its status as
// a dot. Posts without media (or with media hidden) show their caption. On
// phones it is the media alone, or the platform icon, with a channel count.
const MonthChip: FC<{
  posts: CalendarPost[];
  options: CalendarViewOptions;
  date: dayjs.Dayjs;
  editPost: () => void;
}> = ({ posts, options, date, editPost }) => {
  const t = useT();
  const { publicationNow } = useCalendar();
  const post = posts[0];
  const status = entryStatus(posts, publicationNow);
  const label = t(status.translationKey, status.label);
  const text = postText(post) || t('no_content', 'no content');
  const media = options.media && postMedia(post).length > 0;
  const [{ opacity }, dragRef] = useEntryDrag(posts, date);

  return (
    <button
      type="button"
      // @ts-ignore
      ref={dragRef}
      onClick={editPost}
      style={{ opacity }}
      aria-label={`${entryChannels(posts)}: ${text} (${label})`}
      data-tooltip-id="tooltip"
      data-tooltip-content={`${entryChannels(posts)} · ${postTime(post)} · ${label}`}
      className={clsx(
        'w-full min-w-0 h-[36px] shrink-0 flex items-center gap-[5px] ps-[3px] pe-[7px] rounded-[10px] text-start text-[12px] text-post0-ink outline-none transition-colors focus-visible:ring-2 focus-visible:ring-post0-ink mobile:justify-center mobile:px-[2px]',
        media
          ? 'bg-post0-fill hover:bg-post0-fill-strong mobile:bg-transparent mobile:h-[40px]'
          : 'bg-post0-fill hover:bg-post0-fill-strong'
      )}
    >
      {media && (
        <span className="relative shrink-0">
          <span className="relative block w-[26px] h-[26px] mobile:w-[34px] mobile:h-[34px] rounded-[6px] mobile:rounded-[8px] overflow-hidden bg-post0-fill-strong">
            <PostMedia post={post} />
          </span>
          <ChannelCount count={posts.length} />
        </span>
      )}
      {/* with media the count sits on it, the row keeps the first channel */}
      <ChannelIcons
        posts={media ? posts.slice(0, 1) : posts}
        photo={options.photo}
        max={1}
        className="mobile:hidden"
      />
      {/* nothing may sit on a platform icon, so its count goes beside it */}
      {!media && (
        <span className="hidden mobile:flex items-center gap-[2px]">
          <PlatformIcon identifier={post.integration.providerIdentifier} size={20} />
          {posts.length > 1 && (
            <span className="text-[10px] font-[700] text-post0-muted tabular-nums">
              +{posts.length - 1}
            </span>
          )}
        </span>
      )}
      <span className="flex-1 min-w-0 truncate mobile:hidden">
        <span className="text-post0-muted tabular-nums">{postTimeShort(post)}</span>
        {(options.caption || !media) && ` · ${text}`}
      </span>
      <span
        className={clsx(
          'w-[6px] h-[6px] shrink-0 rounded-full mobile:hidden',
          publicationToneDot[status.tone]
        )}
        aria-hidden="true"
      />
    </button>
  );
};

// A post in the week board: its media as a poster, the caption under it. On
// phones the week is an agenda, so the poster sits beside the caption.
const PosterItem: FC<{
  posts: CalendarPost[];
  options: CalendarViewOptions;
  date: dayjs.Dayjs;
  editPost: () => void;
}> = ({ posts, options, date, editPost }) => {
  const t = useT();
  const { selected, setSelected, publicationNow } = useCalendar();
  const [duration, setDuration] = useState<number>();
  const post = posts[0];
  const status = entryStatus(posts, publicationNow);
  const statusLabel = t(status.translationKey, status.label);
  const tag = post.tags[0]?.tag;
  const [{ opacity }, dragRef] = useEntryDrag(posts, date);
  // phones have no room for the inspector, a tap opens the post
  const choose = useCallback(() => {
    if (window.matchMedia('(max-width: 1025px)').matches) {
      editPost();
      return;
    }
    setSelected(post.id);
  }, [editPost, post.id]);
  const chosen = posts.some((row) => row.id === selected);

  return (
    <button
      type="button"
      // @ts-ignore
      ref={dragRef}
      onClick={choose}
      onDoubleClick={editPost}
      style={{ opacity }}
      className="group w-full min-w-0 flex flex-col gap-[6px] text-start outline-none mobile:flex-row mobile:items-center mobile:gap-[12px]"
    >
      <div
        className={clsx(
          'relative w-full aspect-[3/4] rounded-[14px] overflow-hidden bg-post0-fill transition-shadow mobile:w-[80px] mobile:shrink-0',
          chosen
            ? 'ring-2 ring-post0-ink ring-offset-2 ring-offset-post0-canvas'
            : 'group-hover:shadow-[0_6px_18px_rgba(36,43,46,0.12)] group-focus-visible:ring-2 group-focus-visible:ring-post0-ink'
        )}
      >
        <PostMedia
          post={post}
          hideMedia={!options.media}
          onDuration={setDuration}
          textClassName="px-[10px] pt-[44px] text-[12px] leading-[1.45] mobile:px-[6px] mobile:pt-[38px] mobile:text-[9px]"
        />
        <ChannelIcons
          posts={posts}
          photo={options.photo}
          max={1}
          onMedia
          className="absolute top-[8px] start-[8px] mobile:top-[6px] mobile:start-[6px]"
        />
        <PostStatusMark state={status.tone === 'danger' ? 'ERROR' : post.state} />
        {duration !== undefined && (
          <span className="absolute bottom-[8px] end-[8px] px-[6px] h-[18px] rounded-full bg-[rgba(0,0,0,0.55)] text-white text-[10.5px] font-[600] tabular-nums flex items-center">
            {formatVideoDuration(duration)}
          </span>
        )}
      </div>
      <div className="min-w-0 flex flex-col gap-[3px] mobile:flex-1">
        {options.photo && (
          <div className="text-[11.5px] leading-[16px] text-post0-ink truncate">
            {entryChannels(posts)}
          </div>
        )}
        {options.caption && (
          <div className="text-[12.5px] font-[600] leading-[1.3] line-clamp-2 break-words">
            {postText(post) || t('no_content', 'no content')}
          </div>
        )}
        {/* the status is its dot; its name follows when there is room and wraps
            out of sight when there is not, so it never shows cut off */}
        <div className="h-[16px] overflow-hidden flex flex-wrap items-center gap-x-[6px] text-[11.5px] leading-[16px] text-post0-muted">
          <span
            className="flex items-center gap-[5px] shrink-0 whitespace-nowrap"
            data-tooltip-id="tooltip"
            data-tooltip-content={statusLabel}
          >
            <span
              className={clsx(
                'w-[6px] h-[6px] rounded-full',
                publicationToneDot[status.tone]
              )}
              aria-hidden="true"
            />
            {postTimeShort(post)}
          </span>
          {tag ? (
            <span className="flex items-center gap-[4px] max-w-full whitespace-nowrap">
              <span
                className="w-[6px] h-[6px] shrink-0 rounded-full"
                style={{ backgroundColor: tag.color }}
              />
              <span className="truncate">{tag.name}</span>
            </span>
          ) : (
            <span className="whitespace-nowrap">{statusLabel}</span>
          )}
        </div>
      </div>
    </button>
  );
};

const Fact: FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div className="h-[33px] flex items-center justify-between gap-[12px] border-b border-post0-hair text-[13px]">
    <span className="text-post0-muted">{label}</span>
    <span className="min-w-0 flex items-center gap-[6px] truncate">
      {children}
    </span>
  </div>
);

// The selected post of the week, or the next one going out
export const CalendarInspector: FC = () => {
  const t = useT();
  const { posts, postDates, selected, publicationNow } = useCalendar();
  const { editPost, deletePost, openStatistics } = usePostActions();
  const [duration, setDuration] = useState<number>();

  const post = useMemo(
    () =>
      posts.find((p) => p.id === selected) ||
      sortBy(
        posts.filter((p) => postDates.get(p).valueOf() > publicationNow),
        (p) => postDates.get(p).valueOf()
      )[0] ||
      posts[posts.length - 1],
    [posts, postDates, selected, publicationNow]
  );
  if (!post) {
    return null;
  }

  const status = getPublicationStatus(post, publicationNow);
  const media = postMedia(post);
  const caption = postText(post);
  const canModify = canModifyCalendarPost(post);

  return (
    <aside className="w-[280px] shrink-0 sticky top-0 self-start flex flex-col gap-[14px] mobile:hidden">
      <div className="relative w-[190px] h-[294px] self-center rounded-[22px] overflow-hidden bg-post0-fill">
        <PostMedia
          key={post.id}
          post={post}
          onDuration={setDuration}
          textClassName="px-[16px] pt-[20px] text-[13px] leading-[1.45]"
        />
        {!!media.length && (
          <div className="absolute inset-x-0 bottom-0 px-[12px] pb-[14px] pt-[40px] bg-[linear-gradient(transparent,rgba(0,0,0,0.45))] text-white text-[11.5px] leading-[1.35]">
            <b className="block mb-[3px]">@{post.integration.name}</b>
            <span className="line-clamp-3">{caption}</span>
          </div>
        )}
      </div>
      <div>
        <div className="text-[18px] font-[700] tracking-[-0.01em] leading-[1.25] line-clamp-2 break-words">
          {caption || t('no_content', 'no content')}
        </div>
        <div className="mt-[8px] flex">
          <StatusChip
            status={status}
            label={t(status.translationKey, status.label)}
          />
        </div>
      </div>
      {status.phase === 'failed' && (
        <div className="rounded-[12px] border border-[rgba(209,51,61,0.25)] bg-[rgba(209,51,61,0.06)] px-[12px] py-[8px] text-[12.5px] leading-[1.4]">
          <div className="font-[600] text-post0-accent">
            {t('post_failed_title', "This post didn't go out")}
          </div>
          <div className="mt-[2px] text-post0-ink">
            {canModify
              ? t(
                  'post_failed_body',
                  'Publishing to {{channel}} failed. Open the post to check it, then try again.',
                  { channel: post.integration.name }
                )
              : t(
                  'mobile_post_failed_body',
                  'Duplicate this post and review {{channel}} before trying again.',
                  { channel: post.integration.name }
                )}
          </div>
        </div>
      )}
      <div className="border-t border-post0-hair">
        <Fact label={t('channel', 'Channel')}>
          <PlatformIcon
            identifier={post.integration.providerIdentifier}
            size={20}
          />
          <span className="truncate">{post.integration.name}</span>
        </Fact>
        <Fact label={t('when', 'When')}>
          {postDates.get(post).format('ddd, MMM D')} · {postTime(post)}
        </Fact>
        <Fact label={t('media', 'Media')}>
          {!media.length
            ? t('text_only', 'Text only')
            : duration !== undefined
            ? `${t('video', 'Video')} · ${formatVideoDuration(duration)}`
            : media.length > 1
            ? `${media.length} ${t('files', 'files')}`
            : isVideo(media[0].path)
            ? t('video', 'Video')
            : t('photo', 'Photo')}
        </Fact>
        <Fact label={t('tag', 'Tag')}>
          {post.tags.map((p) => p.tag.name).join(', ') || t('none', 'None')}
        </Fact>
      </div>
      <div className="flex gap-[8px]">
        <button
          type="button"
          onClick={editPost(post, true)}
          className="flex-1 h-[38px] rounded-full bg-white border border-post0-line text-[13.5px] font-[600] hover:bg-post0-hover"
        >
          {t('duplicate', 'Duplicate')}
        </button>
        {canModify && (
          <button
            type="button"
            onClick={editPost(post, false)}
            className="flex-1 h-[38px] rounded-full bg-post0-ink text-white text-[13.5px] font-[600] hover:opacity-90"
          >
            {status.phase === 'failed'
              ? t('edit_and_retry', 'Edit and retry')
              : t('edit', 'Edit')}
          </button>
        )}
      </div>
      <div className="flex justify-center gap-[16px] text-[12.5px] text-post0-muted">
        <button
          type="button"
          className="hover:text-post0-ink"
          onClick={() => window.open(`/p/${post.id}?share=true`, '_blank')}
        >
          {t('preview', 'Preview')}
        </button>
        {!!post.releaseId && post.releaseId !== 'missing' && (
          <button
            type="button"
            className="hover:text-post0-ink"
            onClick={openStatistics(post.id)}
          >
            {t('statistics', 'Statistics')}
          </button>
        )}
        {canDeleteCalendarPost(post) && (
          <button
            type="button"
            className="hover:text-post0-accent"
            onClick={deletePost(post)}
          >
            {t('delete', 'Delete')}
          </button>
        )}
      </div>
    </aside>
  );
};

const DebugJsonModal: FC<{ post: any }> = ({ post }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { closeCurrent } = useModals();

  const copyPostId = useCallback(() => {
    copy(post.id);
    toaster.show(
      t('post_id_copied', 'Post ID copied to clipboard'),
      'success'
    );
    closeCurrent();
  }, [post, toaster, t, closeCurrent]);

  const copyJson = useCallback(async () => {
    try {
      const data = await (
        await fetch(`/posts/group/${post.group}/debug-export`)
      ).json();
      copy(JSON.stringify(data, null, 2));
      toaster.show(
        t('debug_json_copied', 'Debug JSON copied to clipboard'),
        'success'
      );
      closeCurrent();
    } catch {
      toaster.show(
        t('debug_json_copy_failed', 'Failed to copy debug data'),
        'warning'
      );
    }
  }, [fetch, post, toaster, t, closeCurrent]);

  return (
    <div className="flex flex-col gap-[16px] p-[16px]">
      <div className="text-textColor text-[14px]">
        {t('debug_choose_copy', 'Choose what you want to copy')}
      </div>
      <div className="flex gap-[10px]">
        <Button onClick={copyPostId}>
          {t('copy_post_id', 'Copy post id')}
        </Button>
        <Button secondary onClick={copyJson}>
          {t('copy_debug_json', 'Copy Debug JSON')}
        </Button>
      </div>
    </div>
  );
};
const CopyDebug = () => {
  const t = useT();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      data-tooltip-id="tooltip"
      data-tooltip-content={t('copy_debug_json', 'Copy Debug JSON')}
    >
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
};
const Duplicate = () => {
  const t = useT();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 32 32"
      fill="none"
      data-tooltip-id="tooltip"
      data-tooltip-content={t('duplicate_post', 'Duplicate Post')}
    >
      <path
        d="M27 5H9C8.46957 5 7.96086 5.21071 7.58579 5.58579C7.21071 5.96086 7 6.46957 7 7V9H5C4.46957 9 3.96086 9.21071 3.58579 9.58579C3.21071 9.96086 3 10.4696 3 11V25C3 25.5304 3.21071 26.0391 3.58579 26.4142C3.96086 26.7893 4.46957 27 5 27H23C23.5304 27 24.0391 26.7893 24.4142 26.4142C24.7893 26.0391 25 25.5304 25 25V23H27C27.5304 23 28.0391 22.7893 28.4142 22.4142C28.7893 22.0391 29 21.5304 29 21V7C29 6.46957 28.7893 5.96086 28.4142 5.58579C28.0391 5.21071 27.5304 5 27 5ZM23 11V13H5V11H23ZM23 25H5V15H23V25ZM27 21H25V11C25 10.4696 24.7893 9.96086 24.4142 9.58579C24.0391 9.21071 23.5304 9 23 9H9V7H27V21Z"
        fill="currentColor"
      />
    </svg>
  );
};
const Preview = () => {
  const t = useT();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 32 32"
      fill="none"
      data-tooltip-id="tooltip"
      data-tooltip-content={t('preview_post', 'Preview Post')}
    >
      <path
        d="M30.9137 15.595C30.87 15.4963 29.8112 13.1475 27.4575 10.7937C24.3212 7.6575 20.36 6 16 6C11.64 6 7.67874 7.6575 4.54249 10.7937C2.18874 13.1475 1.12499 15.5 1.08624 15.595C1.02938 15.7229 1 15.8613 1 16.0012C1 16.1412 1.02938 16.2796 1.08624 16.4075C1.12999 16.5062 2.18874 18.8538 4.54249 21.2075C7.67874 24.3425 11.64 26 16 26C20.36 26 24.3212 24.3425 27.4575 21.2075C29.8112 18.8538 30.87 16.5062 30.9137 16.4075C30.9706 16.2796 31 16.1412 31 16.0012C31 15.8613 30.9706 15.7229 30.9137 15.595ZM16 24C12.1525 24 8.79124 22.6012 6.00874 19.8438C4.86704 18.7084 3.89572 17.4137 3.12499 16C3.89551 14.5862 4.86686 13.2915 6.00874 12.1562C8.79124 9.39875 12.1525 8 16 8C19.8475 8 23.2087 9.39875 25.9912 12.1562C27.1352 13.2912 28.1086 14.5859 28.8812 16C27.98 17.6825 24.0537 24 16 24ZM16 10C14.8133 10 13.6533 10.3519 12.6666 11.0112C11.6799 11.6705 10.9108 12.6075 10.4567 13.7039C10.0026 14.8003 9.88377 16.0067 10.1153 17.1705C10.3468 18.3344 10.9182 19.4035 11.7573 20.2426C12.5965 21.0818 13.6656 21.6532 14.8294 21.8847C15.9933 22.1162 17.1997 21.9974 18.2961 21.5433C19.3924 21.0892 20.3295 20.3201 20.9888 19.3334C21.6481 18.3467 22 17.1867 22 16C21.9983 14.4092 21.3657 12.884 20.2408 11.7592C19.1159 10.6343 17.5908 10.0017 16 10ZM16 20C15.2089 20 14.4355 19.7654 13.7777 19.3259C13.1199 18.8864 12.6072 18.2616 12.3045 17.5307C12.0017 16.7998 11.9225 15.9956 12.0768 15.2196C12.2312 14.4437 12.6122 13.731 13.1716 13.1716C13.731 12.6122 14.4437 12.2312 15.2196 12.0769C15.9956 11.9225 16.7998 12.0017 17.5307 12.3045C18.2616 12.6072 18.8863 13.1199 19.3259 13.7777C19.7654 14.4355 20 15.2089 20 16C20 17.0609 19.5786 18.0783 18.8284 18.8284C18.0783 19.5786 17.0609 20 16 20Z"
        fill="currentColor"
      />
    </svg>
  );
};
const OpenPost = () => {
  const t = useT();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      data-tooltip-id="tooltip"
      data-tooltip-content={t('open_post', 'Open Post')}
    >
      <path
        d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2Zm6.93 6h-2.95a15.65 15.65 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.93 8ZM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96ZM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26Zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56A7.99 7.99 0 0 1 5.08 16Zm2.95-8H5.08a7.99 7.99 0 0 1 4.33-3.56A15.65 15.65 0 0 0 8.03 8ZM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96ZM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2Zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56ZM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38Z"
        fill="currentColor"
      />
    </svg>
  );
};
export const Statistics = () => {
  const t = useT();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 32 32"
      fill="none"
      data-tooltip-id="tooltip"
      data-tooltip-content={t('post_details', 'Post details')}
    >
      <path
        d="M28 25H27V5C27 4.73478 26.8946 4.48043 26.7071 4.29289C26.5196 4.10536 26.2652 4 26 4H19C18.7348 4 18.4804 4.10536 18.2929 4.29289C18.1054 4.48043 18 4.73478 18 5V10H12C11.7348 10 11.4804 10.1054 11.2929 10.2929C11.1054 10.4804 11 10.7348 11 11V16H6C5.73478 16 5.48043 16.1054 5.29289 16.2929C5.10536 16.4804 5 16.7348 5 17V25H4C3.73478 25 3.48043 25.1054 3.29289 25.2929C3.10536 25.4804 3 25.7348 3 26C3 26.2652 3.10536 26.5196 3.29289 26.7071C3.48043 26.8946 3.73478 27 4 27H28C28.2652 27 28.5196 26.8946 28.7071 26.7071C28.8946 26.5196 29 26.2652 29 26C29 25.7348 28.8946 25.4804 28.7071 25.2929C28.5196 25.1054 28.2652 25 28 25ZM20 6H25V25H20V6ZM13 12H18V25H13V12ZM7 18H11V25H7V18Z"
        fill="currentColor"
      />
    </svg>
  );
};

export const DeletePost = () => {
  const t = useT();
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      data-tooltip-id="tooltip"
      data-tooltip-content={t('delete_post', 'Delete Post')}
    >
      <path
        d="M15 10V18H9V10H15ZM14 4H9.9L8.9 5H6V7H18V5H15L14 4ZM17 8H7V18C7 19.1 7.9 20 9 20H15C16.1 20 17 19.1 17 18V8Z"
        fill="currentColor"
      />
    </svg>
  );
};
