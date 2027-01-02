'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import type {
  SeoAuditDetail,
  SeoAuditList,
  SeoCreditPacks,
  SeoLookupKind,
  SeoPlan,
  SeoRankTracking,
  SeoStrength,
  SeoTodos,
  SeoTrends,
  SeoWebsiteIcon,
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

// whether the website typed on the first visit opens, and its icon. It only
// reads, but as a POST, so the domain stays out of addresses that logs keep
export const useSeoWebsiteIcon = (domain: string | null) => {
  const fetch = useFetch();
  const look = useCallback(
    async ([, website]: [string, string]) => {
      const response = await fetch('/seo/website/icon', {
        method: 'POST',
        body: JSON.stringify({ domain: website }),
      });
      if (!response.ok) {
        throw new Error(String(response.status));
      }
      return response.json();
    },
    [fetch]
  );
  return useSWR<SeoWebsiteIcon>(
    domain ? ['seo-website-icon', domain] : null,
    look,
    // a look that failed says nothing about the website, and each new one
    // counts against the day's limit
    { shouldRetryOnError: false, revalidateOnFocus: false }
  );
};

// every trend of the overview in one read
export const useSeoTrends = () => {
  const load = useLoad();
  return useSWR<SeoTrends>('/seo/overview', load);
};

// the websites the workspace watches and how strong they are
export const useSeoStrength = () => {
  const load = useLoad();
  return useSWR<SeoStrength>('/seo/strength', load, {
    shouldRetryOnError: (error: Error) => error.message !== '404',
  });
};

// this week's plan of the overview, and the lists behind its numbers
const checking = ({ verdicts }: SeoPlan) =>
  [verdicts.ai, verdicts.google, verdicts.site].some(
    (p) => p.kind === 'checking'
  );

// How often a running check is asked about, and for how long: often at first,
// then less, and after ten minutes no more. An answer can stay out for a day
const WAITS = [
  { every: 5000, lasts: 2 * 60 * 1000 },
  { every: 30000, lasts: 8 * 60 * 1000 },
];

export const useSeoPlan = () => {
  const load = useLoad();
  const [stage, setStage] = useState(0);
  const [every, setEvery] = useState(0);
  // its three answers change as the checks behind them finish
  const read = useSWR<SeoPlan>('/seo/plan', load, { refreshInterval: every });
  const waiting = !!read.data && checking(read.data);
  const wait = waiting ? WAITS[stage] : undefined;

  useEffect(() => {
    setEvery(wait?.every ?? 0);
    if (!waiting) {
      setStage(0);
      return;
    }
    if (!wait) {
      return;
    }
    const timer = setTimeout(() => setStage(stage + 1), wait.lasts);
    return () => clearTimeout(timer);
  }, [waiting, stage, wait]);

  return {
    data: read.data,
    error: read.error,
    mutate: read.mutate,
    // still running, and no longer asked about
    stopped: waiting && !wait,
    again: () => {
      setStage(0);
      return read.mutate();
    },
  };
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
