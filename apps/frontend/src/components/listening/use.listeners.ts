'use client';

import { useCallback } from 'react';
import useSWR from 'swr';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useLoad } from '@post0/frontend/components/create/use.video.projects';
import {
  isChecking,
  Listener,
  ListenerDraft,
  Listeners,
  Outcome,
} from '@post0/frontend/components/listening/listening.types';

const POLL_MS = 5000;

// These answers carry a reason written for the person. Listening uses 503 for
// "not turned on", so it is not only the 4xx ones.
const WORDED = [400, 404, 409, 503];

// The shared fetch can leave a request open for good after its payment or
// trial dialog, and the controls here stay disabled until there is an answer
const ANSWER_WAIT_MS = 30000;

export const outcomeOf = async <T>(
  request: Promise<Response>
): Promise<Outcome<T>> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const response = await Promise.race([
    request.catch((): null => null),
    new Promise<null>((resolve) => {
      timer = setTimeout(resolve, ANSWER_WAIT_MS, null);
    }),
  ]);
  clearTimeout(timer);
  const body = await response?.json().catch((): null => null);
  if (response?.ok) {
    return { kind: 'done', data: body as T };
  }
  const message = Array.isArray(body?.message)
    ? body.message[0]
    : body?.message;
  return {
    kind: 'refused',
    status: response?.status ?? 0,
    message:
      WORDED.includes(response?.status ?? 0) && typeof message === 'string'
        ? message
        : null,
  };
};

// What a refusal says when the server's answer carried no words of its own
export const useRefusalText = () => {
  const t = useT();
  return ({ status, message }: { status: number; message: string | null }) =>
    message ??
    (status === 402
      ? t('listening_no_plan', 'Your plan does not include listening.')
      : t('listening_failed', 'That did not work. Try again.'));
};

// A button's name with what it acts on, "Delete: Home cooks"
export const useActionLabel = (name: string) => {
  const t = useT();
  return (action: string) =>
    t('listening_action_for', '{{action}}: {{name}}', {
      action,
      name,
      interpolation: { escapeValue: false },
    });
};

export const useListeners = () => {
  const load = useLoad();
  return useSWR<Listeners>('/listeners', load, {
    refreshInterval: (data) =>
      data && isChecking(data.listeners) ? POLL_MS : 0,
  });
};

export const useListenerActions = () => {
  const fetch = useFetch();

  const save = useCallback(
    (id: string | undefined, draft: ListenerDraft) =>
      outcomeOf<Listener>(
        fetch(id ? `/listeners/${id}` : '/listeners', {
          method: id ? 'PUT' : 'POST',
          body: JSON.stringify(draft),
        })
      ),
    []
  );

  const check = useCallback(
    (id: string) =>
      outcomeOf<NonNullable<Listener['lastRun']>>(
        fetch(`/listeners/${id}/run`, { method: 'POST' })
      ),
    []
  );

  const remove = useCallback(
    (id: string) =>
      outcomeOf<{ id: string }>(
        fetch(`/listeners/${id}`, { method: 'DELETE' })
      ),
    []
  );

  return { save, check, remove };
};
