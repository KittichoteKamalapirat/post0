'use client';

import { useCallback } from 'react';
import useSWRInfinite from 'swr/infinite';
import { uniqBy } from 'lodash';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import {
  Inspiration,
  InspirationFilters,
  InspirationPage,
  InspirationPatch,
  isFiltered,
} from '@post0/frontend/components/inspiration/inspiration.types';

// What saving a link ends in. The server's reason is only kept for a 400,
// which is the one answer written for the person (a link from elsewhere).
export type SaveOutcome =
  | { kind: 'saved'; inspiration: Inspiration }
  | { kind: 'duplicate'; inspiration: Inspiration }
  | { kind: 'error'; message: string | null };

type Pages = InspirationPage[] | undefined;

const listPath = (filters: InspirationFilters, page: number) => {
  const query = new URLSearchParams({ page: String(page) });
  if (filters.platform) {
    query.set('platform', filters.platform);
  }
  if (filters.channelId) {
    query.set('channelId', filters.channelId);
  }
  if (filters.unused) {
    query.set('unused', 'true');
  }
  if (filters.search) {
    query.set('search', filters.search);
  }
  return `/inspirations?${query}`;
};

const mapItems = (
  pages: Pages,
  id: string,
  change: (item: Inspiration) => Inspiration
): Pages =>
  pages?.map((page) => ({
    ...page,
    results: page.results.map((item) => (item.id === id ? change(item) : item)),
  }));

const dropItem = (pages: Pages, id: string): Pages =>
  pages?.map((page) => ({
    ...page,
    results: page.results.filter((item) => item.id !== id),
  }));

const addFirst = (pages: Pages, item: Inspiration): Pages =>
  pages?.map((page, index) =>
    index === 0 ? { ...page, results: [item, ...page.results] } : page
  );

const rejection = async (response: Response) => {
  if (response.status !== 400) {
    return null;
  }
  const body = await response.json().catch(() => null);
  const message = Array.isArray(body?.message) ? body.message[0] : body?.message;
  return typeof message === 'string' ? message : null;
};

// The saved links for one set of filters, loaded a page at a time, and the
// four changes a person makes to them. A change shows at once and is undone
// if the server refuses it.
export const useInspirationBoard = (filters: InspirationFilters) => {
  const fetch = useFetch();
  const load = useCallback(async (path: string): Promise<InspirationPage> => {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error(String(response.status));
    }
    return response.json();
  }, []);
  const { data, error, size, setSize, mutate, isLoading } = useSWRInfinite<
    InspirationPage,
    Error
  >(
    (index, previous) =>
      previous && index >= previous.pages ? null : listPath(filters, index + 1),
    load,
    // every loaded page is asked again, not only the first: a change on one
    // moves the links on the pages after it
    { keepPreviousData: true, revalidateAll: true }
  );

  const loadedPages = data?.length ?? 0;
  const loadingMore = !!data && size > loadedPages;
  const hasMore = !!data && loadedPages < (data[loadedPages - 1]?.pages ?? 0);
  const loadMore = useCallback(() => {
    if (hasMore && !loadingMore) {
      setSize(size + 1);
    }
  }, [hasMore, loadingMore, size, setSize]);

  // A change under a filter can take a link out of the list (marking it used
  // under "Not used yet"), so the pages are loaded again then.
  const settle = isFiltered(filters);

  const save = useCallback(
    async (url: string): Promise<SaveOutcome> => {
      try {
        const response = await fetch('/inspirations', {
          method: 'POST',
          body: JSON.stringify({ url }),
        });
        if (!response.ok) {
          return { kind: 'error', message: await rejection(response) };
        }
        const { inspiration, created } = await response.json();
        if (!created) {
          return { kind: 'duplicate', inspiration };
        }
        if (!settle) {
          await mutate((pages) => addFirst(pages, inspiration), {
            revalidate: false,
          });
        }
        return { kind: 'saved', inspiration };
      } catch {
        return { kind: 'error', message: null };
      }
    },
    [settle]
  );

  const update = useCallback(
    async (id: string, patch: InspirationPatch) => {
      try {
        await mutate(
          async (pages) => {
            const response = await fetch(`/inspirations/${id}`, {
              method: 'PUT',
              body: JSON.stringify(patch),
            });
            if (!response.ok) {
              throw new Error(String(response.status));
            }
            const saved: Inspiration = await response.json();
            return mapItems(pages, id, () => saved);
          },
          {
            optimisticData: (pages) =>
              mapItems(pages, id, (item) => ({
                ...item,
                ...(patch.note !== undefined && { note: patch.note || null }),
                ...(patch.channelIds && { channelIds: patch.channelIds }),
                ...(patch.used !== undefined && {
                  usedAt: patch.used ? new Date().toISOString() : null,
                }),
              })),
            rollbackOnError: true,
            revalidate: settle,
          }
        );
        return true;
      } catch {
        return false;
      }
    },
    [settle]
  );

  const remove = useCallback(async (id: string) => {
    try {
      await mutate(
        async (pages) => {
          const response = await fetch(`/inspirations/${id}`, {
            method: 'DELETE',
          });
          if (!response.ok) {
            throw new Error(String(response.status));
          }
          return dropItem(pages, id);
        },
        {
          optimisticData: (pages) => dropItem(pages, id),
          rollbackOnError: true,
          revalidate: false,
        }
      );
      return true;
    } catch {
      return false;
    }
  }, []);

  // The link goes back where its date puts it, so the pages are loaded again.
  const restore = useCallback(async (id: string) => {
    try {
      const response = await fetch(`/inspirations/${id}/restore`, {
        method: 'POST',
      });
      if (!response.ok) {
        return false;
      }
      await mutate();
      return true;
    } catch {
      return false;
    }
  }, []);

  return {
    items: uniqBy(data?.flatMap((page) => page.results) ?? [], 'id'),
    isLoading,
    failed: !!error,
    hasMore,
    loadingMore,
    loadMore,
    retry: useCallback(() => mutate(), []),
    save,
    update,
    remove,
    restore,
  };
};
