'use client';

import useSWR from 'swr';
import { useCallback } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { seen } from '@post0/frontend/components/design/working';
import { send } from '@post0/frontend/components/create/use.video.projects';
import type { SiteCheckResult } from '@post0/nestjs-libraries/dtos/site-check/site.check.dto';

export const useSiteCheck = (site: string) => {
  const fetch = useFetch();
  const load = useCallback(async (path: string) => {
    const answer = await seen(send<SiteCheckResult>(fetch(path)));
    if ('data' in answer) {
      return answer.data;
    }
    throw new Error(
      answer.error?.startsWith('ThrottlerException')
        ? 'That is a lot of checks. Please try again in an hour.'
        : answer.error || 'Something went wrong on our side. Please try again.'
    );
  }, []);
  return useSWR<SiteCheckResult, Error>(
    site ? `/public/site-check?url=${encodeURIComponent(site)}` : null,
    load,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
    }
  );
};
