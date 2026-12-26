'use client';

import { useCallback, useEffect, useRef } from 'react';
import useSWRInfinite from 'swr/infinite';
import { uniqBy } from 'lodash';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useLoad } from '@post0/frontend/components/create/use.video.projects';
import { outcomeOf } from '@post0/frontend/components/listening/use.listeners';
import {
  ListenerMatch,
  MatchPage,
  MatchPatch,
} from '@post0/frontend/components/listening/listening.types';

type Pages = MatchPage[] | undefined;

const matchesPath = (listenerId: string | null, page: number) => {
  const query = new URLSearchParams({ page: String(page) });
  if (listenerId) {
    query.set('listenerId', listenerId);
  }
  return `/listeners/matches?${query}`;
};

const changeIn = (pages: Pages, id: string, patch: MatchPatch): Pages =>
  pages?.map((page) => ({
    ...page,
    results: patch.dismissed
      ? page.results.filter((match) => match.id !== id)
      : page.results.map((match) =>
          match.id === id && patch.used !== undefined
            ? { ...match, usedAt: patch.used ? new Date().toISOString() : null }
            : match
        ),
  }));

// The ideas of every listener or of one, loaded a page at a time. They are
// asked again when `checked` changes, which is when a check has ended.
export const useMatches = (
  listenerId: string | null,
  checked: string | null
) => {
  const fetch = useFetch();
  const load = useLoad();
  const { data, error, size, setSize, mutate, isLoading } = useSWRInfinite<
    MatchPage,
    Error
  >(
    (index, previous) =>
      previous && index >= previous.pages
        ? null
        : matchesPath(listenerId, index + 1),
    load,
    // every loaded page is asked again: a new or dismissed idea moves the
    // ones on the pages after it
    { keepPreviousData: true, revalidateAll: true }
  );

  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (checked === null) {
      return;
    }
    if (seen.current !== null && seen.current !== checked) {
      void mutate();
    }
    seen.current = checked;
  }, [checked]);

  const loadedPages = data?.length ?? 0;
  const loadingMore = !!data && size > loadedPages;
  const hasMore = !!data && loadedPages < (data[loadedPages - 1]?.pages ?? 0);
  const loadMore = useCallback(() => {
    if (hasMore && !loadingMore) {
      setSize(size + 1);
    }
  }, [hasMore, loadingMore, size, setSize]);

  // The change shows at once and is undone if the server refuses it
  const update = useCallback(
    async (id: string, patch: MatchPatch) => {
      try {
        await mutate(
          async (pages) => {
            const outcome = await outcomeOf<ListenerMatch>(
              fetch(`/listeners/matches/${id}`, {
                method: 'PUT',
                body: JSON.stringify(patch),
              })
            );
            if (outcome.kind === 'refused') {
              throw new Error(String(outcome.status));
            }
            return changeIn(pages, id, patch);
          },
          {
            optimisticData: (_, pages) => changeIn(pages, id, patch),
            rollbackOnError: true,
          }
        );
        return true;
      } catch {
        return false;
      }
    },
    [mutate]
  );

  return {
    items: uniqBy(data?.flatMap((page) => page.results) ?? [], 'id'),
    isLoading,
    failed: !!error,
    hasMore,
    loadingMore,
    loadMore,
    reload: useCallback(() => mutate(), [mutate]),
    update,
  };
};
