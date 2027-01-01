'use client';

import { useCallback } from 'react';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useLoad } from '@post0/frontend/components/create/use.video.projects';
import type {
  LaunchpadDraft,
  LaunchpadMine,
  LaunchpadProductView,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

export type LaunchpadForm = {
  url: string;
  name: string;
  tagline: string;
  description: string;
  logo: string;
  picture: string;
  categories: string[];
  price: string;
  makerName: string;
  makerX: string;
  storeUrl: string;
  videoUrl: string;
  offer: string;
  story: string;
};

const FAILED = 'Something went wrong on our side. Please try again.';

// The server's reason is only shown when it was written for the person. It
// answers with a list when fields are not filled in right
const answerOf = async <T>(request: Promise<Response>) => {
  const response = await request.catch((): null => null);
  const body = await response?.json().catch((): null => null);
  if (response?.ok) {
    return { data: body as T };
  }
  const message = [body?.message].flat()[0];
  return {
    error:
      response && response.status < 500 && typeof message === 'string'
        ? message.startsWith('ThrottlerException')
          ? 'That is a lot of pages. Please try again in an hour.'
          : message
        : FAILED,
  };
};

export const useLaunchpadMine = () => {
  const load = useLoad();
  return useSWR<LaunchpadMine>('/launchpad/mine', load);
};

// Everything that is waiting or live, for an admin
export const useLaunchpadReview = (admin: boolean) => {
  const load = useLoad();
  return useSWR<LaunchpadMine>(admin ? '/launchpad/review' : null, load);
};

// One number for a product, wherever it is on the page. A new count from the
// server starts again from that count
export const useLaunchpadVotes = ({
  id,
  votes,
}: Pick<LaunchpadProductView, 'id' | 'votes'>) => {
  const { data = votes, mutate } = useSWR<number>(
    `launchpad-votes-${id}-${votes}`,
    null
  );
  const setVotes = useCallback(
    (next: number) => mutate(next, { revalidate: false }),
    [mutate]
  );
  return { votes: data, setVotes };
};

export const useLaunchpadActions = () => {
  const fetch = useFetch();

  const read = useCallback(
    (url: string) =>
      answerOf<LaunchpadDraft>(
        fetch(`/public/launchpad/read?url=${encodeURIComponent(url)}`)
      ),
    []
  );
  const launch = useCallback(
    (form: LaunchpadForm) =>
      answerOf<LaunchpadProductView>(
        fetch('/launchpad/products', {
          method: 'POST',
          body: JSON.stringify(form),
        })
      ),
    []
  );
  const upload = useCallback((file: File) => {
    const body = new FormData();
    body.append('file', file);
    return answerOf<{ path: string }>(
      fetch('/media/upload-simple', { method: 'POST', body })
    );
  }, []);
  const vote = useCallback(
    (id: string, voted: boolean) =>
      answerOf<{ votes: number }>(
        fetch(`/launchpad/products/${id}/vote`, {
          method: voted ? 'POST' : 'DELETE',
        })
      ),
    []
  );
  const remove = useCallback(
    (id: string) =>
      answerOf(fetch(`/launchpad/products/${id}`, { method: 'DELETE' })),
    []
  );
  const review = useCallback(
    (id: string, change: { hidden?: boolean; now?: boolean }) =>
      answerOf(
        fetch(`/launchpad/products/${id}/review`, {
          method: 'PUT',
          body: JSON.stringify(change),
        })
      ),
    []
  );

  const signOut = useCallback(async () => {
    await fetch('/user/logout', { method: 'POST' }).catch((): null => null);
    window.location.href = '/';
  }, []);

  return { read, launch, upload, vote, remove, review, signOut };
};

// The account is a Post0 one, so signing in happens there and comes back to
// where the person was
export const signInFor = (path: string) => {
  window.location.href = `/api/auth/launchpad?path=${encodeURIComponent(path)}`;
};
