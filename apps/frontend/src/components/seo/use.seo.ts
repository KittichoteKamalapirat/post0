'use client';

import { useCallback, useEffect, useRef } from 'react';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import type {
  SeoAuditDetail,
  SeoAuditList,
  SeoCreditPacks,
  SeoLookupKind,
  SeoPlan,
  SeoRankTracking,
  SeoTodos,
  SeoTrends,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import {
  SeoCheck,
  SeoLookup,
  SeoLookups,
  SeoOverview,
} from '@post0/frontend/components/seo/seo.types';

const useLoad = () => {
  const fetch = useFetch();
  return useCallback(
    async (path: string) => {
      const response = await fetch(path);
      if (!response.ok) {
        throw new Error(String(response.status));
      }
      return response.json();
    },
    [fetch]
  );
};

// false once the component is gone, for what follows a long request
export const useMounted = () => {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return mounted;
};

export const useSeoOverview = () => {
  const load = useLoad();
  return useSWR<SeoOverview>('/seo/checks', load);
};

// every trend of the page in one read, for the overview and for where /seo lands
export const useSeoTrends = (wanted = true) => {
  const load = useLoad();
  return useSWR<SeoTrends>(wanted ? '/seo/overview' : null, load);
};

// this week's plan of the overview, and the lists behind its numbers
export const useSeoPlan = () => {
  const load = useLoad();
  return useSWR<SeoPlan>('/seo/plan', load, {
    // its three answers change as the checks behind them finish
    refreshInterval: (plan) =>
      plan &&
      [plan.verdicts.ai, plan.verdicts.google, plan.verdicts.site].some(
        (p) => p.kind === 'checking'
      )
        ? 5000
        : 0,
  });
};

// the packs of extra credits on sale, and what was bought before
export const useSeoCreditPacks = () => {
  const load = useLoad();
  return useSWR<SeoCreditPacks>('/seo/credits', load);
};

// The server fetches new answers only when a running check is read, so the
// page has to keep asking
export const useSeoCheck = (id: string | null) => {
  const load = useLoad();
  const path = id ? `/seo/checks/${encodeURIComponent(id)}` : null;
  return useSWR<SeoCheck>(path, load, {
    refreshInterval: (check) => (check?.status === 'running' ? 10000 : 0),
    shouldRetryOnError: (error: Error) => error.message !== '404',
  });
};

export const useSeoLookups = (kind: SeoLookupKind) => {
  const load = useLoad();
  return useSWR<SeoLookups>(`/seo/lookups?kind=${kind}`, load, {
    refreshInterval: (data) =>
      data?.lookups.some((p) => p.status === 'running') ? 5000 : 0,
  });
};

// the keywords checked on Google every week, null when none are
export const useSeoRankTracker = () => {
  const load = useLoad();
  return useSWR<{ tracker: SeoRankTracking | null }>(
    '/seo/rank-trackers',
    load
  );
};

// A full check runs in the background, so the page keeps asking until it is over
export const useSeoAudits = (wanted = true) => {
  const load = useLoad();
  return useSWR<SeoAuditList>(wanted ? '/seo/audits' : null, load, {
    refreshInterval: (data) =>
      data?.audits.some((p) => p.status === 'running') ? 3000 : 0,
  });
};

// read once a check is over, when nothing about it changes any more
export const useSeoAudit = (id: string) => {
  const load = useLoad();
  return useSWR<SeoAuditDetail>(`/seo/audits/${encodeURIComponent(id)}`, load, {
    shouldRetryOnError: (error: Error) => error.message !== '404',
  });
};

export const useSeoLookup = (id: string) => {
  const load = useLoad();
  return useSWR<SeoLookup>(`/seo/lookups/${encodeURIComponent(id)}`, load, {
    // a run is only still going when its page was left or reloaded
    refreshInterval: (lookup) => (lookup?.status === 'running' ? 5000 : 0),
    shouldRetryOnError: (error: Error) => error.message !== '404',
  });
};

// The to-do list of a finished check, made the first time it is asked for. That
// takes under a minute, so after two it is not coming
export const useSeoTodos = (id: string) => {
  const load = useLoad();
  const since = useRef(Date.now());
  return useSWR<SeoTodos>(`/seo/checks/${encodeURIComponent(id)}/todos`, load, {
    refreshInterval: (data) =>
      data?.making && Date.now() - since.current < 2 * 60 * 1000 ? 5000 : 0,
    // each try at a list costs us a model call, so not on every look back
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    shouldRetryOnError: false,
  });
};
