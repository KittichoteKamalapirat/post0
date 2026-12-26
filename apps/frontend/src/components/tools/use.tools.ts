'use client';

import { useCallback } from 'react';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import {
  send,
  useLoad,
} from '@post0/frontend/components/create/use.video.projects';
import type {
  CreatorTools,
  HookResult,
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
