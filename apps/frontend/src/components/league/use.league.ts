'use client';

import { useCallback } from 'react';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import {
  send,
  useLoad,
} from '@post0/frontend/components/create/use.video.projects';
import type { LeagueState } from '@post0/frontend/components/league/league.types';

export const useLeague = () => {
  const load = useLoad();
  return useSWR<LeagueState>('/league', load);
};

export const useLeagueActions = () => {
  const fetch = useFetch();
  const join = useCallback(
    (name: string) =>
      send<LeagueState>(
        fetch('/league', { method: 'POST', body: JSON.stringify({ name }) })
      ),
    []
  );
  const rename = useCallback(
    (name: string) =>
      send<LeagueState>(
        fetch('/league', { method: 'PUT', body: JSON.stringify({ name }) })
      ),
    []
  );
  const leave = useCallback(
    () => send<LeagueState>(fetch('/league', { method: 'DELETE' })),
    []
  );
  return { join, rename, leave };
};
