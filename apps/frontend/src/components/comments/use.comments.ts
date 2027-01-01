'use client';

import { useCallback } from 'react';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import {
  send,
  useLoad,
} from '@post0/frontend/components/create/use.video.projects';
import type {
  CommentReply,
  CommentsPage,
} from '@post0/frontend/components/comments/comments.types';

// Every load asks the platforms, so it is not repeated on every look
export const useComments = () => {
  const load = useLoad();
  return useSWR<CommentsPage>('/comments', load, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
};

export const useReply = () => {
  const fetch = useFetch();
  return useCallback(
    (integration: string, comment: string, message: string) =>
      send<CommentReply>(
        fetch('/comments/reply', {
          method: 'POST',
          body: JSON.stringify({ integration, comment, message }),
        })
      ),
    []
  );
};
