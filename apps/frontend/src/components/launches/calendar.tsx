'use client';

import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import React, {
  FC,
  Fragment,
  memo,
  useCallback,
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
import { groupBy, sortBy } from 'lodash';
import SafeImage from '@post0/react/helpers/safe.image';
import { extend } from 'dayjs';
import { isUSCitizen } from './helpers/isuscitizen.utils';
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
import { getPublicationStatus } from '@post0/frontend/components/launches/publication-status';
import { ChevronUpIcon } from '@post0/frontend/components/ui/icons';
import { useMediaDirectory } from '@post0/react/helpers/use.media.directory';
import { isVideo } from '@post0/frontend/components/new-launch/composer.steps';
import { formatVideoDuration } from '@post0/frontend/components/new-launch/video-duration';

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

// The current time badge at the start of the now line
const NowTime: FC<{ time: string }> = ({ time }) => (
  <div className="rounded-[6px] bg-newTableTextFocused px-[6px] text-[12px] leading-[20px] font-[500] text-black whitespace-nowrap">
    {time}
  </div>
);

// Current time line between the slots of the day view, as tall as the slot's bottom margin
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
    {/* same format as the slot labels */}
    <NowTime time={now.format(isUSCitizen() ? 'hh:mm A' : 'LT')} />
    <div className="flex-1 h-[3px] bg-newTableTextFocused" />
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

      const data = await (await fetch(`/posts/group/${post.group}`)).json();
      if (!data?.posts?.length) {
        toaster.show(t('post_not_found', 'Post not found'), 'warning');
        mutate();
        return;
      }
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
        askClose: true,
        fullScreen: true,
        classNames: {
          modal: 'w-[100%] max-w-[1400px] text-textColor',
        },
        children: (
          <ExistingData value={data}>
            <AddEditModal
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
      if (
        !(await deleteDialog(
          t(
            'are_you_sure_you_want_to_delete_post',
            'Are you sure you want to delete post?'
          ),
          undefined,
          undefined,
          undefined,
          true
        ))
      ) {
        return;
      }

      await fetch(`/posts/${post.group}`, {
        method: 'DELETE',
      });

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
      <div className="absolute start-0 top-0 w-full h-full flex flex-col overflow-auto scrollbar scrollbar-thumb-fifth scrollbar-track-newBgColor">
        {options.map((option, index) => (
          <Fragment key={option[0].time}>
            {/* sits in the 20px gap under the previous slot */}
            {index === nowIndex && (
              <DayNowLine
                now={now}
                className={clsx(index > 0 && '-mt-[20px]')}
              />
            )}
            <div className="text-center text-[14px] min-h-[21px] shrink-0">
              {slotDate(startDate, option[0].time).format(
                isUSCitizen() ? 'hh:mm A' : 'LT'
              )}
            </div>
            <div
              key={option[0].time}
              className="min-h-[60px] shrink-0 rounded-[10px] flex justify-center items-center gap-[10px] mb-[20px]"
            >
              <DaySlotColumn option={option} startDate={startDate} />
            </div>
          </Fragment>
        ))}
        {nowIndex === options.length && (
          <DayNowLine now={now} className="-mt-[20px]" />
        )}
      </div>
    </div>
  );
};
export const WeekView = () => {
  const { startDate, currentHour } = useCalendar();

  const days = useMemo(() => {
    dayjs.locale(i18next.resolvedLanguage || 'en');
    const weekStart = newDayjs(startDate);
    return Array.from({ length: 7 }, (_, i) => weekStart.add(i, 'day'));
  }, [i18next.resolvedLanguage, startDate]);

  return (
    <div className="flex-1 flex gap-[24px] min-w-0">
      <div className="flex-1 min-w-0 overflow-x-auto">
        <div className="grid grid-cols-7 gap-[10px] min-w-[700px]">
          {days.map((day) => {
            const today = day.isSame(currentHour, 'day');
            return (
              <div key={day.format('YYYY-MM-DD')} className="min-w-0 flex flex-col">
                <div
                  className={clsx(
                    'h-[30px] mb-[12px] flex items-center gap-[6px] border-b border-post0-hair text-[12px] font-[600] uppercase tracking-[0.04em]',
                    today ? 'text-post0-accent' : 'text-post0-muted'
                  )}
                >
                  {day.format('ddd')}
                  <span
                    className={clsx(
                      'text-[15px] tracking-normal tabular-nums',
                      today
                        ? 'min-w-[22px] h-[22px] px-[6px] rounded-full bg-post0-accent text-white flex items-center justify-center'
                        : 'text-post0-ink'
                    )}
                  >
                    {day.date()}
                  </span>
                </div>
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
  const t = useT();

  // Use dayjs to get localized day names
  const localizedDays = useMemo(() => {
    const currentLanguage = i18next.resolvedLanguage || 'en';
    dayjs.locale(currentLanguage);

    const days = [];
    // Starting from Monday (1) to Sunday (7)
    for (let i = 1; i <= 7; i++) {
      days.push({
        name: newDayjs().day(i).format('dddd'),
        short: newDayjs().day(i).format('ddd'),
      });
    }
    return days;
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
      let label = 'current-month';
      if (currentDay.month() < currentMonth) label = 'previous-month';
      if (currentDay.month() > currentMonth) label = 'next-month';
      calendarDays.push({
        day: currentDay,
        label,
      });

      // Move to the next day
      currentDay = currentDay.add(1, 'day');
    }
    return calendarDays;
  }, [startDate]);

  return (
    <div className="flex flex-col text-textColor flex-1">
      <div className="flex-1 flex relative">
        {/* on phones the whole month fits the width, posts show as channel avatars */}
        <div className="grid grid-cols-7 tablet:[grid-template-columns:repeat(7,_minmax(100px,_1fr))] mobile:!grid-cols-7 grid-rows-[62px_auto] mobile:grid-rows-[36px_auto] gap-[4px] mobile:gap-[2px] rounded-[10px] absolute start-0 top-0 overflow-auto w-full h-full scrollbar scrollbar-thumb-tableBorder scrollbar-track-secondary">
          {localizedDays.map((day) => (
            <div
              key={day.name}
              className="z-[20] p-2 mobile:p-0 bg-newTableHeader flex justify-center items-center flex-col h-[62px] mobile:h-[36px] rounded-[8px] sticky top-0"
            >
              <div className="mobile:hidden">{day.name}</div>
              <div className="hidden mobile:block text-[13px]">{day.short}</div>
            </div>
          ))}
          {calendarDays.map((date, index) => (
            <div
              key={index}
              className="text-center items-center justify-center flex mobile:min-w-0"
            >
              <CalendarColumn
                getDate={newDayjs(date.day).endOf('day')}
                randomHour={true}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
export const ListView = () => {
  const t = useT();
  const user = useUser();
  const { integrations, loading, listPosts, listState } = useCalendar();
  const emptyMessage =
    listState === 'scheduled'
      ? t('no_upcoming_posts', 'No upcoming posts scheduled')
      : listState === 'draft'
      ? t('no_draft_posts', 'No draft posts')
      : listState === 'published'
      ? t('no_published_posts', 'No published posts')
      : t('no_posts', 'No posts');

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
      <div className="flex flex-col flex-1 items-center justify-center">
        <div className="text-textColor">{t('loading', 'Loading...')}</div>
      </div>
    );
  }

  if (listPosts.length === 0) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center">
        <div className="text-textColor text-[16px]">{emptyMessage}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[10px] flex-1 relative">
      <div className="absolute start-0 top-0 w-full h-full flex flex-col overflow-auto scrollbar scrollbar-thumb-fifth scrollbar-track-newBgColor">
        {groupedPosts.map(([dateKey, datePosts]) => (
          <Fragment key={dateKey}>
            <div className="text-center text-[14px] min-h-[21px] text-textColor font-[500] mt-[10px]">
              {newDayjs(dateKey).format(isUSCitizen() ? 'dddd, MMMM D, YYYY' : 'dddd, D MMMM YYYY')}
            </div>
            <div className="flex flex-col gap-[10px] mb-[20px] px-[10px]">
              {datePosts.map((post) => (
                <CalendarItem
                  key={post.id}
                  display="day"
                  isBeforeNow={false}
                  date={fromUtc(post.publishDate)}
                  state={post.state}
                  statistics={openStatistics(post.id)}
                  missingRelease={openMissingRelease(post.id)}
                  openPost={openPost(post)}
                  editPost={editPost(post, false)}
                  duplicatePost={editPost(post, true)}
                  copyDebugJson={user?.isSuperAdmin ? copyDebugJson(post) : undefined}
                  post={post}
                  integrations={integrations}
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
  const { display } = useCalendar();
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
}> = memo((props) => {
  const t = useT();

  const { getDate, randomHour } = props;
  const user = useUser();
  const {
    integrations,
    posts,
    postDates,
    changeDate,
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
  const [showAll, setShowAll] = useState(false);
  const showAllFunc = useCallback(() => {
    setShowAll(true);
  }, []);
  const showLessFunc = useCallback(() => {
    setShowAll(false);
  }, []);
  const list = useMemo(() => {
    if (showAll) {
      return postList;
    }
    return postList.slice(0, 3);
  }, [postList, showAll]);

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

      // Find the post to check its state
      const post = posts.find((p) => p.id === item.id);
      // a week column is a whole day, the post keeps its time of day
      const time = post && display === 'week' ? postDates.get(post) : undefined;
      const date = time
        ? getDate.hour(time.hour()).minute(time.minute())
        : getDate;
      if (time && date.isBefore(newDayjs())) {
        toaster.show(
          t('date_passed', 'This time has already passed'),
          'warning'
        );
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
        changeDate(item.id, date);
      }
      const { status } = await fetch(`/posts/${item.id}/date`, {
        method: 'PUT',
        body: JSON.stringify({
          date: date.utc().format('YYYY-MM-DDTHH:mm:ss'),
          action,
          // published posts always confirm via the modal before reaching here;
          // for QUEUE posts the flag is a no-op on the server
          ...(action === 'schedule' ? { republish: true } : {}),
        }),
      });
      if (status !== 500) {
        if (item.interval || action === 'schedule') {
          reloadCalendarView();
          return;
        }
        return;
      }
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
      askClose: true,
      fullScreen: true,
      classNames: {
        modal: 'w-[100%] max-w-[1400px] text-textColor',
      },
      children: (
        <AddEditModal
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
            randomHour
              ? getDate.hour(Math.floor(Math.random() * 24))
              : display === 'week'
              ? getDate.isSame(newDayjs(), 'day')
                ? newDayjs().add(10, 'minute')
                : getDate.hour(9)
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
  }, [integrations, getDate, sets, signature, display]);

  const addProvider = useAddProvider(reloadCalendarView);

  if (display === 'week') {
    return (
      <div
        ref={drop as any}
        className={clsx(
          'flex-1 flex flex-col gap-[16px] min-h-[160px] rounded-[16px] transition-shadow',
          canDrop && 'ring-2 ring-post0-ink ring-offset-4 ring-offset-post0-canvas',
          loading && 'animate-pulse'
        )}
      >
        {list.map((post) => (
          <PosterItem
            key={post.id}
            post={post}
            date={getDate}
            editPost={editPost(post, false)}
          />
        ))}
        {postList.length > 3 && (
          <button
            type="button"
            onClick={showAll ? showLessFunc : showAllFunc}
            className="self-start text-[12px] font-[600] text-post0-muted hover:text-post0-ink"
          >
            {showAll
              ? t('show_less', '- Show less')
              : `+${postList.length - 3} ${t('more', 'more')}`}
          </button>
        )}
        {!isBeforeNow && (
          <button
            type="button"
            onClick={integrations.length ? addModal : addProvider}
            className={clsx(
              'w-full rounded-[14px] border border-dashed border-post0-hair-strong text-post0-muted text-[12px] leading-[1.35] flex flex-col items-center justify-center gap-[2px] px-[8px] text-center transition-colors hover:bg-post0-hover hover:text-post0-ink',
              postList.length ? 'h-[64px]' : 'aspect-[3/4]'
            )}
          >
            <span className="text-[16px] leading-none">+</span>
            {!postList.length && t('nothing_yet', 'Nothing yet.')}
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className={clsx(
        'flex flex-col w-full min-h-full relative',
        isBeforeNow && 'repeated-strip',
        loading && 'animate-pulse',
        isBeforeNow
          ? 'cursor-not-allowed'
          : 'border border-newTextColor/5 rounded-[8px]'
      )}
      ref={drop as any}
    >
      {display === 'month' && (
        <div
          className={clsx(
            'pt-[3px] text-[14px] mobile:pt-[2px] mobile:text-[12px] flex justify-center'
          )}
        >
          {/* every day number gets the same box so only today's is filled */}
          <div
            className={clsx(
              'h-[24px] min-w-[24px] px-[5px] mobile:h-[20px] mobile:min-w-[20px] mobile:px-[4px] rounded-[6px] flex items-center justify-center',
              getDate.isSame(currentHour, 'day') &&
                'bg-newTableTextFocused text-black font-[600]'
            )}
          >
            {getDate.date()}
          </div>
        </div>
      )}
      <div
        className={clsx(
          'relative flex flex-col flex-1 text-white rounded-[8px] min-h-[70px]',
          display === 'month' && 'mobile:min-h-[44px]',
          canDrop && 'border border-post0-ink'
        )}
      >
        <div
          className={clsx(
            'flex-col text-[12px] pointer w-full flex scrollbar scrollbar-thumb-tableBorder scrollbar-track-secondary',
            isBeforeNow ? 'flex-1' : 'cursor-pointer',
            isBeforeNow && postList.length === 0 && 'col-calendar',
            // the "Date passed" hint is wider than a phone month cell
            display === 'month' && 'mobile:before:hidden'
          )}
        >
          {loading && (
            <div className="h-full w-full p-[5px] animate-pulse absolute left-0 top-0 z-[50]">
              <div className="h-full w-full bg-newSettings rounded-[10px]" />
            </div>
          )}
          {list.map((post) => (
            <div
              key={post.id}
              className={clsx(
                'text-textColor p-[2.5px] relative flex flex-col justify-center items-center'
              )}
            >
              <div
                className={clsx(
                  'relative w-full flex flex-col items-center p-[2.5px]',
                  display === 'month' && 'mobile:p-0'
                )}
              >
                <CalendarItem
                  display={display as 'day' | 'week' | 'month'}
                  isBeforeNow={isBeforeNow}
                  date={getDate}
                  state={post.state}
                  statistics={openStatistics(post.id)}
                  missingRelease={openMissingRelease(post.id)}
                  openPost={openPost(post)}
                  editPost={editPost(post, false)}
                  duplicatePost={editPost(post, true)}
                  copyDebugJson={user?.isSuperAdmin ? copyDebugJson(post) : undefined}
                  post={post}
                  integrations={integrations}
                  deletePost={deletePost(post)}
                />
              </div>
            </div>
          ))}
          {!showAll && postList.length > 3 && (
            <div
              className="text-center hover:underline py-[5px] text-textColor"
              onClick={showAllFunc}
            >
              <span className={clsx(display === 'month' && 'mobile:hidden')}>
                {t('show_more', '+ Show more')} ({postList.length - 3})
              </span>
              {display === 'month' && (
                <span className="hidden mobile:inline">
                  +{postList.length - 3}
                </span>
              )}
            </div>
          )}
          {showAll && postList.length > 3 && (
            <div
              className="text-center hover:underline py-[5px]"
              onClick={showLessFunc}
            >
              <span className={clsx(display === 'month' && 'mobile:hidden')}>
                {t('show_less', '- Show less')}
              </span>
              {display === 'month' && (
                <ChevronUpIcon size={16} className="hidden mobile:inline" />
              )}
            </div>
          )}
        </div>
        {!isBeforeNow && (
          <div
            className="pb-[2.5px] px-[5px] flex-1 flex"
            onClick={integrations.length ? addModal : addProvider}
          >
            <div
              className={clsx(
                display === ('month' as any)
                  ? 'flex-1 min-h-[40px] w-full'
                  : !postList.length
                  ? 'min-h-full w-full p-[5px]'
                  : 'min-h-[40px] w-full',
                'flex items-center justify-center cursor-pointer pb-[2.5px]'
              )}
            >
              {display !== 'day' && (
                <div
                  className={clsx(
                    'group hover:before:h-[30px] w-full h-full rounded-[10px] flex justify-center items-center text-white'
                  )}
                >
                  {/* z-[16]: above the now line (z-[15]), under the sticky day headers (z-[20]) */}
                  <div
                    className={`group-hover:before:content-["+"] pb-[5px] flex justify-center items-center rounded-[8px] transition-all group-hover:bg-btnPrimary w-full h-full max-w-[40px] max-h-[40px] relative z-[16]`}
                  />
                </div>
              )}
              {display === 'day' && (
                <div
                  className={`group/slot w-full h-full rounded-[10px] py-[10px] flex-wrap hover:border hover:border-seventh flex justify-center items-center gap-[20px] mobile:gap-[12px]`}
                >
                  {/* the hint fades the avatars only: platform icons keep their
                      brand colours */}
                  {integrations.map((selectedIntegrations) => (
                    <div
                      className="relative"
                      key={selectedIntegrations.identifier}
                    >
                      <div
                        className={clsx(
                          'relative w-[52px] h-[52px] rounded-[8px] flex justify-center items-center filter transition-all duration-500'
                        )}
                      >
                        <SafeImage
                          src={
                            selectedIntegrations.picture || '/no-picture.jpg'
                          }
                          className="rounded-[8px] transition-all opacity-30 grayscale group-hover/slot:grayscale-0 group-hover/slot:opacity-100"
                          alt={selectedIntegrations.identifier}
                          width={52}
                          height={52}
                        />
                        <PlatformIcon
                          identifier={selectedIntegrations.identifier}
                          size={20}
                          className="absolute z-10 -bottom-[4px] -end-[8px]"
                          tileClassName="rounded-[6px] border border-fifth"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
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
  integrations: Integrations[];
  state: State;
  display: 'day' | 'week' | 'month';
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
    state,
    display,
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
      item: {
        id: post.id,
        interval: !!post.intervalInDays,
        date,
      },
      collect: (monitor) => ({
        opacity: monitor.isDragging() ? 0 : 1,
      }),
    }),
    []
  );
  const hasTag = !!post.tags?.length;
  return (
    <div
      // @ts-ignore
      ref={dragRef}
      className={clsx(
        'w-full flex h-full flex-1 flex-col group',
        'relative',
        state === 'ERROR' && 'rounded-[10px] ring-2 ring-red-500',
        state === 'PUBLISHED' && 'rounded-[10px] ring-2 ring-green-500'
      )}
      style={{
        opacity,
      }}
    >
      {state === 'ERROR' && (
        <div
          className={clsx(
            'absolute -top-[6px] -start-[6px] z-20 w-[18px] h-[18px] rounded-full bg-red-500 flex items-center justify-center text-white text-[11px] font-bold cursor-pointer',
            display === 'month' && 'mobile:hidden'
          )}
          data-tooltip-id="tooltip"
          data-tooltip-class-name="!max-w-[400px] break-words"
          data-tooltip-content={post.error || 'An error occurred while publishing this post'}
        >
          !
        </div>
      )}
      {state === 'PUBLISHED' && (
        <div
          className={clsx(
            'absolute -top-[6px] -start-[6px] z-20 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-green-500 text-white',
            display === 'month' && 'mobile:hidden'
          )}
          role="status"
          aria-label={publicationStatusLabel}
          data-tooltip-id="tooltip"
          data-tooltip-content={publicationStatusLabel}
        >
          <svg
            width="11"
            height="11"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m3.5 8.25 2.75 2.75 6.25-6.25" />
          </svg>
        </div>
      )}
      {showCreationMethodBadge && (
        <div className="absolute -bottom-[4px] -right-[4px] z-10">
          <CreationMethodBadge
            creationMethod={post.creationMethod}
            ringColor="var(--new-bgColor)"
          />
        </div>
      )}
      {/* Tagged posts keep the coloured tag bar. Untagged posts get no bar:
          the quick actions float over the card's top corner on hover. */}
      <div
        className={clsx(
          'text-[11px] max-h-[24px] h-[24px] min-h-[24px] items-center justify-center gap-[6px] px-[5px]',
          hasTag
            ? 'text-white w-full rounded-tr-[10px] rounded-tl-[10px] flex bg-btnPrimary'
            : 'hidden group-hover:flex absolute top-[6px] end-[6px] z-[17] rounded-full px-[8px] bg-newBgColorInner text-newTextColor border border-newTableBorder',
          display === 'month' && 'mobile:hidden'
        )}
        style={{
          backgroundColor: post?.tags?.[0]?.tag?.color,
        }}
      >
        <div
          className={clsx(
            post?.tags?.[0]?.tag?.color ? 'text-shadow-tags' : '',
            'group-hover:hidden cursor-pointer'
          )}
        >
          {post.tags.map((p) => p.tag.name).join(', ')}
        </div>
        {copyDebugJson && (
          <div
            className={clsx(
              'hidden group-hover:block hover:underline cursor-pointer',
              post?.tags?.[0]?.tag?.color && 'text-shadow-tags'
            )}
            onClick={copyDebugJson}
          >
            <CopyDebug />
          </div>
        )}
        {(state === 'PUBLISHED' || state === 'ERROR') &&
          !post.intervalInDays &&
          post.releaseURL?.startsWith('http') && (
            <div
              className={clsx(
                'hidden group-hover:block hover:underline cursor-pointer',
                post?.tags?.[0]?.tag?.color && 'mix-blend-difference'
              )}
              onClick={openPost}
            >
              <OpenPost />
            </div>
          )}{' '}
        {((post.integration.providerIdentifier === 'x' && disableXAnalytics) || !post.releaseId) ? (
          <></>
        ) : post.releaseId === 'missing' && missingRelease ? (
          <div
            className={clsx(
              'hidden group-hover:block hover:underline cursor-pointer',
              post?.tags?.[0]?.tag?.color && 'text-shadow-tags'
            )}
            onClick={missingRelease}
          >
            <Statistics />
          </div>
        ) : post.releaseId !== 'missing' ? (
          <div
            className={clsx(
              'hidden group-hover:block hover:underline cursor-pointer',
              post?.tags?.[0]?.tag?.color && 'text-shadow-tags'
            )}
            onClick={statistics}
          >
            <Statistics />
          </div>
        ) : (
          <></>
        )}{' '}
        <div
          className={clsx(
            'hidden group-hover:block hover:underline cursor-pointer',
            post?.tags?.[0]?.tag?.color && 'text-shadow-tags'
          )}
          onClick={preview}
        >
          <Preview />
        </div>
        <div
          className={clsx(
            'hidden group-hover:block hover:underline cursor-pointer',
            post?.tags?.[0]?.tag?.color && 'text-shadow-tags'
          )}
          onClick={duplicatePost}
        >
          <Duplicate />
        </div>
        <div
          className={clsx(
            'hidden group-hover:block hover:underline cursor-pointer text-red-500',
            post?.tags?.[0]?.tag?.color && 'text-shadow-tags'
          )}
          onClick={deletePost}
        >
          <DeletePost />
        </div>
      </div>
      <div
        onClick={editPost}
        className={clsx(
          'gap-[5px] w-full flex h-full flex-1 p-[8px] text-[14px] bg-newColColor',
          hasTag ? 'rounded-br-[10px] rounded-bl-[10px]' : 'rounded-[10px]',
          'relative',
          display === 'month' &&
            'mobile:p-[4px] mobile:rounded-[10px] mobile:justify-center'
        )}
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
            tileClassName="rounded-[6px] border border-fifth"
          />
        </div>
        <div
          className={clsx(
            'w-full flex-1 flex flex-col min-h-[40px]',
            display === 'month' && 'mobile:hidden'
          )}
        >
          <div className="mb-[3px] flex min-w-0">
            <span
              className={clsx(
                'inline-flex max-w-full items-center gap-[4px] rounded-full px-[6px] py-[1px] text-[10px] font-[600] leading-[14px]',
                publicationStatusToneClasses[publicationStatus.tone]
              )}
              aria-label={`${t(
                'publication_status',
                'Publication status'
              )}: ${publicationStatusLabel}`}
            >
              <span
                className="h-[5px] w-[5px] shrink-0 rounded-full bg-current"
                aria-hidden="true"
              />
              <span className="truncate">{publicationStatusLabel}</span>
            </span>
          </div>
          <div className="w-full relative flex-1">
            <div className="absolute top-0 start-0 w-full text-ellipsis break-words line-clamp-1 text-start">
              {stripHtmlValidation('none', post.content, false, true, false) ||
                t('no_content', 'no content')}
            </div>
          </div>
        </div>
        {showTime && (
          <div className="text-textColor/50 text-[12px] whitespace-nowrap flex items-center">
            {fromUtc(post.publishDate).format(isUSCitizen() ? 'hh:mm A' : 'HH:mm')}
          </div>
        )}
      </div>
    </div>
  );
});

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

// the first media of a post filling its box, or its text on a white card
const PostMedia: FC<{
  post: CalendarPost;
  onDuration?: (duration: number) => void;
  textClassName?: string;
}> = ({ post, onDuration, textClassName }) => {
  const mediaDirectory = useMediaDirectory();
  const first = postMedia(post)[0];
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
      <video
        src={mediaDirectory.set(first.path) + '#t=0.1'}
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
        state === 'PUBLISHED' ? 'text-post0-green' : 'text-post0-accent'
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

// A post in the week board: its media as a poster, the caption under it
const PosterItem: FC<{
  post: CalendarPost;
  date: dayjs.Dayjs;
  editPost: () => void;
}> = ({ post, date, editPost }) => {
  const t = useT();
  const { selected, setSelected, publicationNow } = useCalendar();
  const [duration, setDuration] = useState<number>();
  const status = getPublicationStatus(post, publicationNow);
  const tag = post.tags[0]?.tag;
  const [{ opacity }, dragRef] = useDrag(
    () => ({
      type: 'post',
      item: {
        id: post.id,
        interval: !!post.intervalInDays,
        date,
      },
      collect: (monitor) => ({
        opacity: monitor.isDragging() ? 0 : 1,
      }),
    }),
    []
  );
  // phones have no room for the inspector, a tap opens the post
  const choose = useCallback(() => {
    if (window.matchMedia('(max-width: 1025px)').matches) {
      editPost();
      return;
    }
    setSelected(post.id);
  }, [editPost, post.id]);

  return (
    <button
      type="button"
      // @ts-ignore
      ref={dragRef}
      onClick={choose}
      onDoubleClick={editPost}
      style={{ opacity }}
      className="group w-full min-w-0 flex flex-col gap-[6px] text-start outline-none"
    >
      <div
        className={clsx(
          'relative w-full aspect-[3/4] rounded-[14px] overflow-hidden bg-post0-fill transition-shadow',
          selected === post.id
            ? 'ring-2 ring-post0-ink ring-offset-2 ring-offset-post0-canvas'
            : 'group-hover:shadow-[0_6px_18px_rgba(36,43,46,0.12)] group-focus-visible:ring-2 group-focus-visible:ring-post0-ink'
        )}
      >
        <PostMedia
          post={post}
          onDuration={setDuration}
          textClassName="px-[10px] pt-[44px] text-[12px] leading-[1.45]"
        />
        <PlatformIcon
          identifier={post.integration.providerIdentifier}
          size={20}
          className="absolute top-[8px] start-[8px]"
          tileClassName="rounded-[6px] shadow-[0_0_0_1.5px_white]"
        />
        <PostStatusMark state={post.state} />
        {duration !== undefined && (
          <span className="absolute bottom-[8px] end-[8px] px-[6px] h-[18px] rounded-full bg-[rgba(0,0,0,0.55)] text-white text-[10.5px] font-[600] tabular-nums flex items-center">
            {formatVideoDuration(duration)}
          </span>
        )}
      </div>
      <div className="text-[12.5px] font-[600] leading-[1.3] line-clamp-2 break-words">
        {postText(post) || t('no_content', 'no content')}
      </div>
      <div className="-mt-[3px] text-[11.5px] leading-[1.35] text-post0-muted flex items-center gap-[4px] min-w-0">
        <span className="shrink-0">{postTime(post)}</span>·
        {tag ? (
          <span className="flex items-center gap-[4px] min-w-0">
            <span
              className="w-[6px] h-[6px] shrink-0 rounded-full"
              style={{ backgroundColor: tag.color }}
            />
            <span className="truncate">{tag.name}</span>
          </span>
        ) : (
          <span className="truncate">{t(status.translationKey, status.label)}</span>
        )}
      </div>
    </button>
  );
};

const inspectorTone: Record<PublicationStatus['tone'], string> = {
  neutral: 'bg-post0-muted',
  danger: 'bg-post0-accent',
  success: 'bg-post0-green',
  info: 'bg-post0-amber',
  warning: 'bg-post0-amber',
};

const Fact: FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div className="h-[35px] flex items-center justify-between gap-[12px] border-b border-post0-hair text-[13px]">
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

  return (
    <aside className="w-[280px] shrink-0 sticky top-0 self-start flex flex-col gap-[14px] mobile:hidden">
      <div className="relative w-[220px] h-[340px] self-center rounded-[22px] overflow-hidden bg-post0-fill">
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
        <span className="mt-[8px] inline-flex items-center gap-[6px] h-[22px] px-[9px] rounded-full bg-post0-fill text-[12px] font-[600]">
          <span
            className={clsx(
              'w-[6px] h-[6px] rounded-full',
              inspectorTone[status.tone]
            )}
          />
          {t(status.translationKey, status.label)}
        </span>
      </div>
      <div className="border-t border-post0-hair">
        <Fact label={t('channel', 'Channel')}>
          <PlatformIcon
            identifier={post.integration.providerIdentifier}
            size={20}
            tileClassName="rounded-[4px]"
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
        <button
          type="button"
          onClick={editPost(post, false)}
          className="flex-1 h-[38px] rounded-full bg-post0-ink text-white text-[13.5px] font-[600] hover:opacity-90"
        >
          {t('edit', 'Edit')}
        </button>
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
        <button
          type="button"
          className="hover:text-post0-accent"
          onClick={deletePost(post)}
        >
          {t('delete', 'Delete')}
        </button>
      </div>
    </aside>
  );
};

const publicationStatusToneClasses: Record<PublicationStatus['tone'], string> =
  {
    neutral: 'bg-newSettings text-textColor/70',
    danger: 'bg-red-500/15 text-red-400',
    success: 'bg-green-500/15 text-green-400',
    info: 'bg-blue-500/15 text-blue-400',
    warning: 'bg-orange-500/15 text-orange-400',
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

export const SetSelectionModal: FC<{
  sets: any[];
  onSelect: (set: any) => void;
  onContinueWithoutSet: () => void;
}> = ({ sets, onSelect, onContinueWithoutSet }) => {
  const t = useT();

  return (
    <div className="flex flex-col gap-4">
      <div className="text-lg font-medium">
        {t('choose_set_or_continue', 'Choose a set or continue without one')}
      </div>

      <div className="flex flex-col gap-2 max-h-60 overflow-y-auto">
        {sets.map((set) => (
          <div
            key={set.id}
            onClick={() => onSelect(set)}
            className="p-3 border border-tableBorder rounded-lg cursor-pointer hover:transition-colors"
          >
            <div className="font-medium">{set.name}</div>
            {set.description && (
              <div className="text-sm text-gray-400 mt-1">
                {set.description}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex gap-2 pt-2 border-t border-tableBorder">
        <button
          onClick={onContinueWithoutSet}
          className="flex-1 px-4 py-2 text-textColor rounded-lg hover:transition-colors"
        >
          {t('continue_without_set', 'Continue without set')}
        </button>
      </div>
    </div>
  );
};
