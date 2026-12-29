'use client';

import 'reflect-metadata';
import {
  createContext,
  FC,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import dayjs from 'dayjs';
import useSWR, { useSWRConfig } from 'swr';
import { countBy } from 'lodash';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { Post, Integration, Tags } from '@prisma/client';
import { useSearchParams } from 'next/navigation';
import isoWeek from 'dayjs/plugin/isoWeek';
import weekOfYear from 'dayjs/plugin/weekOfYear';
import { extend } from 'dayjs';
import useCookie from 'react-use-cookie';
import {
  fromUtc,
  newDayjs,
} from '@post0/frontend/components/layout/set.timezone';
import {
  expandPostsList,
  expandPosts,
} from '@post0/helpers/utils/posts.list.minify';
import { getPublicationRefreshInterval } from '@post0/frontend/components/launches/publication-status';
extend(isoWeek);
extend(weekOfYear);

export type ListStateFilter = 'all' | 'this-week' | 'scheduled' | 'draft' | 'published';

export const CalendarContext = createContext({
  startDate: newDayjs().startOf('isoWeek').format('YYYY-MM-DD'),
  endDate: newDayjs().endOf('isoWeek').format('YYYY-MM-DD'),
  customer: null as string | null,
  loading: true,
  // the posts of the view in sight could not be loaded
  loadError: false,
  sets: [] as { name: string; id: string; content: string[] }[],
  setsLoading: false,
  signature: undefined as any,
  comments: [] as Array<{
    date: string;
    total: number;
  }>,
  integrations: [] as (Integrations & {
    refreshNeeded?: boolean;
  })[],
  trendings: [] as string[],
  posts: [] as Array<
    Post & {
      canEditSchedule?: boolean;
      integration: Integration;
      tags: {
        tag: Tags;
      }[];
    }
  >,
  // the publish date of each post, in the user's timezone. Keyed by the post
  // itself, the occurrences of a recurring post share the same id
  postDates: new Map<object, dayjs.Dayjs>(),
  reloadCalendarView: () => {
    /** empty **/
  },
  dayOrigin: 'week' as 'week' | 'month',
  resumeCalendar: () => {},
  openDay: (_date: dayjs.Dayjs) => {},
  display: 'week',
  setFilters: (filters: {
    startDate: string;
    endDate: string;
    display: 'week' | 'month' | 'day' | 'list';
    customer: string | null;
  }) => {
    /** empty **/
  },
  changeDate: (id: string, date: dayjs.Dayjs) => {
    /** empty **/
  },
  // List view specific
  listPosts: [] as Array<
    Post & {
      integration: Integration;
      tags: {
        tag: Tags;
      }[];
    }
  >,
  listPage: 0,
  listTotalPages: 0,
  setListPage: (page: number) => {
    /** empty **/
  },
  listState: 'all' as ListStateFilter,
  setListState: (state: ListStateFilter) => {
    /** empty **/
  },
  publicationNow: Date.now(),
  selectedChannels: null as string[] | null,
  setSelectedChannels: (channels: string[] | null) => {
    /** empty **/
  },
  currentHour: newDayjs().startOf('hour'),
  // the post shown in the week inspector
  selected: null as string | null,
  setSelected: (id: string | null) => {
    /** empty **/
  },
  search: '',
  setSearch: (search: string) => {
    /** empty **/
  },
  // posts in view per channel, before the channel filter
  channelCounts: {} as Record<string, number>,
});

export interface Integrations {
  refreshNeeded?: boolean;
  name: string;
  originalName?: string;
  needsDisplayName?: boolean;
  id: string;
  disabled?: boolean;
  inBetweenSteps: boolean;
  editor: 'none' | 'normal' | 'markdown' | 'html';
  stripLinks?: boolean;
  display: string;
  identifier: string;
  type: string;
  picture: string;
  changeProfilePicture: boolean;
  additionalSettings: string;
  changeNickName: boolean;
  refreshInformation?: boolean;
  time: {
    time: number;
  }[];
  customer?: {
    name?: string;
    id?: string;
  };
}

// Helper function to get start and end dates based on display type
export function getDateRange(display: string, referenceDate?: string) {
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
    default:
      return {
        startDate: date.startOf('isoWeek').format('YYYY-MM-DD'),
        endDate: date.endOf('isoWeek').format('YYYY-MM-DD'),
      };
  }
}

// The current time rounded down to the unit. It checks on every minute, so it
// also catches up within a minute after the computer wakes up from sleep.
export const useNow = (unit: 'minute' | 'hour' = 'minute') => {
  const [now, setNow] = useState(() => newDayjs().startOf(unit).valueOf());
  useEffect(() => {
    let timeout: NodeJS.Timeout;
    const tick = () => {
      // same number = no re-render, so the hour clock only renders once an hour
      setNow(newDayjs().startOf(unit).valueOf());
      timeout = setTimeout(tick, 60000 - (Date.now() % 60000));
    };
    tick();
    return () => clearTimeout(timeout);
  }, [unit]);
  return useMemo(() => newDayjs(now), [now]);
};

// The first posts of a state's list and how many it holds, whatever range the
// calendar shows: the sidebar counts and the next post both read it.
export const usePostsListHead = (
  state: Exclude<ListStateFilter, 'this-week'>,
  customer: string | null
) => {
  const fetch = useFetch();
  return useSWR(`posts-list-total-${state}-${customer || ''}`, async () => {
    const params = new URLSearchParams({
      page: '0',
      limit: '3',
      state,
      customer: customer || '',
    });
    return expandPostsList(await (await fetch(`/posts/list?${params}`)).json());
  });
};

export const CalendarWeekProvider: FC<{
  children: ReactNode;
  integrations: Integrations[];
}> = ({ children, integrations }) => {
  const fetch = useFetch();
  const { mutate: mutateGlobal } = useSWRConfig();
  const [internalData, setInternalData] = useState([] as any[]);
  const [publicationNow, setPublicationNow] = useState(Date.now());
  const [trendings] = useState<string[]>([]);
  const searchParams = useSearchParams();
  // A 7-column week doesn't fit a phone, so default small screens (tailwind `mobile`) to the day view
  const [displaySaved, setDisplaySaved] = useCookie(
    'calendar-display',
    typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 1025px)').matches
      ? 'day'
      : 'week'
  );
  const display = searchParams.get('display') || displaySaved;

  // List view state
  const [listPage, setListPage] = useState(0);
  const [listState, setListStateRaw] = useState<ListStateFilter>('all');
  const setListState = useCallback((next: ListStateFilter) => {
    setListStateRaw(next);
    setListPage(0);
  }, []);

  // Initialize with current date range based on URL params or defaults
  const initStartDate = searchParams.get('startDate');
  const initEndDate = searchParams.get('endDate');
  const initCustomer = searchParams.get('customer');

  const initialRange =
    initStartDate && initEndDate
      ? { startDate: initStartDate, endDate: initEndDate }
      : getDateRange(display);

  const [selectedChannels, setSelectedChannelsRaw] = useState<
    string[] | null
  >(null);
  const setSelectedChannels = useCallback((next: string[] | null) => {
    setSelectedChannelsRaw(next);
    setListPage(0);
  }, []);

  const [filters, setFilters] = useState({
    startDate: initialRange.startDate,
    endDate: initialRange.endDate,
    customer: initCustomer || null,
    display,
  });

  useEffect(() => {
    setSelectedChannels(null);
  }, [filters.customer]);

  const [dayOrigin, setDayOrigin] = useState<'week' | 'month'>(
    display === 'month' || searchParams.get('from') === 'month' ? 'month' : 'week'
  );
  const [lastView, setLastView] = useState<'week' | 'month' | 'day'>(() => {
    const view = display === 'list' ? searchParams.get('view') : display;
    return view === 'month' || view === 'day' ? view : 'week';
  });

  const currentHour = useNow('hour');
  const thisWeek = filters.display === 'list' && listState === 'this-week';
  const pagedList = filters.display === 'list' && !thisWeek;
  const range = thisWeek
    ? getDateRange('week', currentHour.format('YYYY-MM-DD'))
    : filters;
  const params = new URLSearchParams({
    display: thisWeek ? 'week' : filters.display,
    customer: filters.customer || '',
    startDate: newDayjs(range.startDate).startOf('day').utc().format(),
    endDate: newDayjs(range.endDate).endOf('day').utc().format(),
  }).toString();

  // a failed load throws, so SWR keeps it as an error instead of an empty
  // calendar
  const loadData = useCallback(async () => {
    const response = await fetch(`/posts?${params}`);
    if (!response.ok) throw new Error(`Could not load posts (${response.status})`);
    return expandPosts(await response.json());
  }, [fetch, params]);

  // List view data fetcher
  const listParams = useMemo(() => {
    return new URLSearchParams({
      page: listPage.toString(),
      limit: '100',
      customer: filters?.customer?.toString() || '',
      state: listState,
      ...(selectedChannels ? { integrations: selectedChannels.join(',') } : {}),
    }).toString();
  }, [listPage, filters.customer, listState, selectedChannels]);

  const loadListData = useCallback(async () => {
    const response = await fetch(`/posts/list?${listParams}`);
    if (!response.ok) throw new Error(`Could not load posts (${response.status})`);
    return expandPostsList(await response.json());
  }, [listParams]);

  // SWR for calendar view
  const {
    data: calendarData,
    error: calendarError,
    isLoading: calendarIsLoading,
    mutate: mutateCalendar,
  } = useSWR(!pagedList ? `/posts-${params}` : null, loadData, {
    refreshInterval: (latestData) => getPublicationRefreshInterval(latestData),
    refreshWhenOffline: false,
    refreshWhenHidden: false,
    revalidateOnFocus: false,
    onSuccess: () => setPublicationNow(Date.now()),
  });

  // SWR for list view
  const {
    data: listData,
    error: listError,
    isLoading: listIsLoading,
    mutate: mutateList,
  } = useSWR(
    pagedList ? `/posts-list-${listParams}` : null,
    loadListData,
    {
      refreshInterval: (latestData) =>
        getPublicationRefreshInterval(latestData),
      refreshWhenOffline: false,
      refreshWhenHidden: false,
      revalidateOnFocus: false,
      onSuccess: () => setPublicationNow(Date.now()),
    }
  );

  const defaultSign = useCallback(async () => {
    return await (await fetch('/signatures/default')).json();
  }, []);

  const setList = useCallback(async () => {
    return (await fetch('/sets')).json();
  }, []);

  const { data: sets, isLoading: setsLoading, mutate } = useSWR('sets', setList, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
  });
  const { data: sign } = useSWR('default-sign', defaultSign, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
  });

  const setFiltersWrapper = useCallback(
    (newFilters: {
      startDate: string;
      endDate: string;
      display: 'week' | 'month' | 'day' | 'list';
      customer: string | null;
    }) => {
      setDisplaySaved(newFilters.display === 'day' ? dayOrigin : newFilters.display);
      setFilters(newFilters);
      setSelected(null);

      // Reset page when switching to list view
      if (newFilters.display === 'list') {
        setListPage(0);
      } else {
        setLastView(newFilters.display);
        if (newFilters.display !== 'day') setDayOrigin(newFilters.display);
      }

      const path = [
        `startDate=${newFilters.startDate}`,
        `endDate=${newFilters.endDate}`,
        `display=${newFilters.display}`,
        newFilters.display === 'list' && `view=${lastView}`,
        (newFilters.display === 'day' || newFilters.display === 'list') &&
          `from=${dayOrigin}`,
        newFilters.customer ? `customer=${newFilters.customer}` : ``,
      ].filter((f) => f);
      window.history.replaceState(null, '', `/launches?${path.join('&')}`);
    },
    [dayOrigin, lastView, setDisplaySaved]
  );

  const resumeCalendar = () =>
    setFiltersWrapper({
      ...getDateRange(lastView, filters.startDate),
      display: lastView,
      customer: filters.customer,
    });
  const openDay = (date: dayjs.Dayjs) =>
    setFiltersWrapper({
      ...getDateRange('day', date.format('YYYY-MM-DD')),
      display: 'day',
      customer: filters.customer,
    });

  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const filterPosts = useCallback(
    (list: any[]) => {
      const query = search.trim().toLowerCase();
      return list.filter(
        (p) =>
          (!selectedChannels || selectedChannels.includes(p.integration.id)) &&
          (!query || (p.content || '').toLowerCase().includes(query))
      );
    },
    [selectedChannels, search]
  );

  const posts = useMemo(() => calendarData?.posts || [], [calendarData?.posts]);
  const comments = useMemo(() => calendarData?.comments || [], [calendarData?.comments]);

  // List view data
  const listPosts = useMemo(
    () => filterPosts(thisWeek ? posts : listData?.posts || []),
    [thisWeek, posts, listData?.posts, filterPosts]
  );
  const listTotal = listData?.total || 0;
  const listTotalPages = thisWeek ? 1 : Math.ceil(listTotal / 100);

  const changeDate = useCallback(
    (id: string, date: dayjs.Dayjs) => {
      setInternalData((d) =>
        d.map((post: Post) => {
          if (post.id === id) {
            return {
              ...post,
              publishDate: date.utc().format('YYYY-MM-DDTHH:mm:ss'),
            };
          }
          return post;
        })
      );
    },
    [posts, internalData]
  );

  useEffect(() => {
    if (posts) {
      setInternalData(posts);
    }
  }, [posts]);

  // Combined reload function that handles both calendar and list views
  const reloadCalendarView = useCallback(() => {
    mutateCalendar();
    mutateList();
    // the sidebar counts and the next post follow the posts too
    mutateGlobal(
      (key) => typeof key === 'string' && key.startsWith('posts-list-total-')
    );
  }, [mutateCalendar, mutateList, mutateGlobal]);

  // Determine loading state based on current view
  const loading = pagedList ? listIsLoading : calendarIsLoading;
  const loadError = pagedList
    ? !!listError && !listData
    : !!calendarError && !calendarData;


  // every calendar cell looks for its posts in the whole list, so the dates
  // are parsed once here instead of in each cell
  const postDates = useMemo(
    () =>
      new Map<object, dayjs.Dayjs>(
        internalData.map((post: Post) => [post, fromUtc(post.publishDate)])
      ),
    [internalData]
  );

  const channelCounts = useMemo(
    () => countBy(internalData, (post: any) => post.integration.id),
    [internalData]
  );

  return (
    <CalendarContext.Provider
      value={{
        trendings,
        reloadCalendarView,
        ...filters,
        posts: calendarIsLoading ? [] : filterPosts(internalData),
        postDates,
        loading,
        loadError,
        integrations,
        dayOrigin,
        resumeCalendar,
        openDay,
        setFilters: setFiltersWrapper,
        changeDate,
        comments,
        sets: sets || [],
        setsLoading,
        signature: sign,
        // List view specific
        listPosts,
        listPage,
        listTotalPages,
        setListPage,
        listState,
        setListState,
        publicationNow,
        selectedChannels,
        setSelectedChannels,
        currentHour,
        selected,
        setSelected,
        search,
        setSearch,
        channelCounts,
      }}
    >
      {children}
    </CalendarContext.Provider>
  );
};

export const useCalendar = () => useContext(CalendarContext);
