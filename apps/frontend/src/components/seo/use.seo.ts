'use client';

import { useCallback, useEffect, useRef } from 'react';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import type { SeoLookupKind } from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import type { SiteCheckResult } from '@post0/nestjs-libraries/dtos/site-check/site.check.dto';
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

// The server fetches new answers only when a running check is read, so the
// page has to keep asking
export const useSeoCheck = (id: string) => {
  const load = useLoad();
  return useSWR<SeoCheck>(`/seo/checks/${encodeURIComponent(id)}`, load, {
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

export const useSeoLookup = (id: string) => {
  const load = useLoad();
  return useSWR<SeoLookup>(`/seo/lookups/${encodeURIComponent(id)}`, load, {
    // a run is only still going when its page was left or reloaded
    refreshInterval: (lookup) => (lookup?.status === 'running' ? 5000 : 0),
    shouldRetryOnError: (error: Error) => error.message !== '404',
  });
};

// The shared checker's answer for one website. Nothing is stored, so only this
// page holds it, and it is asked for again only when the customer says so
export const useSeoSiteCheck = (domain: string) => {
  const fetch = useFetch();
  const load = useCallback(
    async ([path]: [string, string]) => {
      const response = await fetch(path, {
        method: 'POST',
        body: JSON.stringify({ domain }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw Object.assign(
          new Error(typeof body?.message === 'string' ? body.message : ''),
          { status: response.status }
        );
      }
      return response.json();
    },
    [fetch, domain]
  );
  return useSWR<SiteCheckResult, Error & { status?: number }>(
    domain ? ['/seo/site', domain] : null,
    load,
    {
      revalidateIfStale: false,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
    }
  );
};
