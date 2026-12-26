'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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
type Change = { id: string; patch: MatchPatch };

const matchesPath = (listenerId: string | null, page: number) => {
  const query = new URLSearchParams({ page: String(page) });
  if (listenerId) {
    query.set('listenerId', listenerId);
  }
  return `/listeners/matches?${query}`;
};

const changeIn = (pages: Pages, { id, patch }: Change): Pages =>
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

  // The changes not answered yet, drawn over the loaded pages. An answer only
  // writes its own change into them, so two made close together cannot undo
  // each other. SWR's optimisticData would hand the second one the pages
  // without the first.
  const [waiting, setWaiting] = useState<Change[]>([]);
  const unanswered = useRef(0);
  const update = useCallback(
    async (id: string, patch: MatchPatch) => {
      const change = { id, patch };
      unanswered.current += 1;
      setWaiting((changes) => [...changes, change]);
      const outcome = await outcomeOf<ListenerMatch>(
        fetch(`/listeners/matches/${id}`, {
          method: 'PUT',
          body: JSON.stringify(patch),
        })
      );
      const saved = outcome.kind === 'done';
      if (saved) {
        void mutate((pages) => changeIn(pages, change), { revalidate: false });
      }
      setWaiting((changes) => changes.filter((other) => other !== change));
      unanswered.current -= 1;
      // asked again once all are answered, as a dismiss moves the later pages
      if (!unanswered.current) {
        void mutate();
      }
      return saved;
    },
    [mutate]
  );
  const shown = waiting.reduce(changeIn, data);

  return {
    items: uniqBy(shown?.flatMap((page) => page.results) ?? [], 'id'),
    isLoading,
    failed: !!error,
    hasMore,
    loadingMore,
    loadMore,
    reload: useCallback(() => mutate(), [mutate]),
    update,
  };
};
