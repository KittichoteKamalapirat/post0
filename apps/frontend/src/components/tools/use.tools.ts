'use client';

import { useCallback } from 'react';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import {
  send,
  useLoad,
} from '@post0/frontend/components/create/use.video.projects';
import type { TrendPeriod } from '@post0/nestjs-libraries/dtos/tools/rising.topics.dto';
import type { SeoMarket } from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import type {
  AccountGrade,
  AdScore,
  CreatorTools,
  FormatBreakdown,
  HookResult,
  RisingTopics,
  WhatNext,
} from '@post0/frontend/components/tools/tools.types';

export const useCreatorTools = () => {
  const load = useLoad();
  return useSWR<CreatorTools>('/creator-tools', load);
};

export const useHookTest = () => {
  const fetch = useFetch();
  return useCallback(
    (line: string) =>
      send<HookResult>(
        fetch('/creator-tools/hook-test', {
          method: 'POST',
          body: JSON.stringify({ line }),
        })
      ),
    []
  );
};

export const useFormatBreakdown = () => {
  const fetch = useFetch();
  return useCallback(
    (words: string, idea: string) =>
      send<FormatBreakdown>(
        fetch('/creator-tools/format', {
          method: 'POST',
          body: JSON.stringify({ words, idea }),
        })
      ),
    []
  );
};

export const useRisingTopics = () => {
  const fetch = useFetch();
  return useCallback(
    (niche: string, period: TrendPeriod, market?: SeoMarket) =>
      send<RisingTopics>(
        fetch('/creator-tools/rising', {
          method: 'POST',
          body: JSON.stringify({ niche, period, market }),
        })
      ),
    []
  );
};

export const useAdScore = () => {
  const fetch = useFetch();
  return useCallback((picture: File) => {
    const body = new FormData();
    body.append('file', picture);
    return send<AdScore>(
      fetch('/creator-tools/ad-score', { method: 'POST', body })
    );
  }, []);
};

export const useGradeAccount = () => {
  const fetch = useFetch();
  return useCallback(
    (integration: string) =>
      send<AccountGrade>(
        fetch('/creator-tools/grade', {
          method: 'POST',
          body: JSON.stringify({ integration }),
        })
      ),
    []
  );
};

export const useWhatNext = () => {
  const fetch = useFetch();
  return useCallback(
    (integration: string) =>
      send<WhatNext>(
        fetch('/creator-tools/next', {
          method: 'POST',
          body: JSON.stringify({ integration }),
        })
      ),
    []
  );
};
