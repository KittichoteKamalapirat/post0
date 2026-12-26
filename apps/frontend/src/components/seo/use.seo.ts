'use client';

import { useCallback } from 'react';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import type { SeoLookupKind } from '@post0/nestjs-libraries/dtos/seo/seo.dto';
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
  return useSWR<SeoLookups>(`/seo/lookups?kind=${kind}`, load);
};

export const useSeoLookup = (id: string) => {
  const load = useLoad();
  return useSWR<SeoLookup>(`/seo/lookups/${encodeURIComponent(id)}`, load, {
    // a run is only still going when its page was left or reloaded
    refreshInterval: (lookup) => (lookup?.status === 'running' ? 5000 : 0),
    shouldRetryOnError: (error: Error) => error.message !== '404',
  });
};
