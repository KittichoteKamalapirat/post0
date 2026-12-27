'use client';

import useSWR, { useSWRConfig } from 'swr';
import { useCallback } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { send } from '@post0/frontend/components/create/use.video.projects';
import type { AiRecommendResult } from '@post0/nestjs-libraries/dtos/ai-recommend/ai.recommend.dto';

export const AI_RECOMMEND_UNAVAILABLE =
  'This check is not available right now. Please try again later.';
const outOfChecks = (weekly: boolean) =>
  `You have used your 3 free checks for today. Come back tomorrow${
    weekly ? ', or sign up to check your own questions' : ''
  }.`;

const resultPath = (id: string, brand: string) =>
  `/public/ai-recommend/${id}${
    brand ? `?brand=${encodeURIComponent(brand)}` : ''
  }`;

// Reading a result is free, so it is asked for until the check is over
export const useAiRecommendResult = (id: string, brand: string) => {
  const fetch = useFetch();
  const load = useCallback(async (path: string) => {
    const answer = await send<AiRecommendResult>(fetch(path));
    if ('data' in answer) {
      return answer.data;
    }
    throw new Error(answer.error || AI_RECOMMEND_UNAVAILABLE);
  }, []);
  return useSWR<AiRecommendResult, Error>(
    id ? resultPath(id, brand) : null,
    load,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      // the old reading stays up while the one for another name loads
      keepPreviousData: true,
      errorRetryCount: 5,
      errorRetryInterval: 3000,
      refreshInterval: (data) => (data?.status === 'pending' ? 3000 : 0),
    }
  );
};

// Asking is paid for. It happens on a press and nowhere else, so it is not SWR,
// which would ask again by itself
export const useAskAiRecommend = (weekly: boolean) => {
  const fetch = useFetch();
  const { mutate } = useSWRConfig();
  return useCallback(
    async (body: { site: string; question: string; brand?: string }) => {
      const answer = await send<AiRecommendResult>(
        fetch('/public/ai-recommend', {
          method: 'POST',
          body: JSON.stringify(body),
        })
      );
      if ('data' in answer) {
        await mutate(
          resultPath(answer.data.id, body.brand || ''),
          answer.data,
          { revalidate: false }
        );
        return answer;
      }
      return {
        error: answer.error?.startsWith('ThrottlerException')
          ? outOfChecks(weekly)
          : answer.error || AI_RECOMMEND_UNAVAILABLE,
      };
    },
    []
  );
};
