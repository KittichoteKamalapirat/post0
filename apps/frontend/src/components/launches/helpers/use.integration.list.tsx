'use client';

import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useCallback } from 'react';
import useSWR from 'swr';

export const useIntegrationList = () => {
  const fetch = useFetch();

  const load = useCallback(async (path: string) => {
    const response = await fetch(path);
    // a failed load is an error, not an account with no channels
    if (!response.ok) throw new Error(`Could not load channels (${response.status})`);
    return (await response.json()).integrations;
  }, []);

  return useSWR('/integrations/list', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    fallbackData: [],
  });
};