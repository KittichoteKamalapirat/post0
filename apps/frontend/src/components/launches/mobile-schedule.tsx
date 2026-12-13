'use client';

import { useState } from 'react';
import { Button } from '@post0/react/form/button';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import { getTimezone, newDayjs } from '../layout/set.timezone';

type Schedule = {
  id: string;
  version: string;
  content: string;
  integrationId: string;
  publishTime: number;
};

export async function loadSchedule(
  fetch: ReturnType<typeof useFetch>,
  id: string
): Promise<Schedule | null> {
  try {
    const result = await fetch(`/posts/${encodeURIComponent(id)}/scheduled`);
    if (!result.ok) return null;
    const post = await result.json();
    return post?.id === id &&
      post.version &&
      Number.isSafeInteger(post.publishTime)
      ? post
      : null;
  } catch {
    return null;
  }
}

export function changeSchedule(
  fetch: ReturnType<typeof useFetch>,
  post: Schedule,
  change:
    | { action: 'cancel' }
    | { action: 'save'; content: string; publishTime: number }
) {
  return fetch(`/posts/${encodeURIComponent(post.id)}/scheduled`, {
    method: 'PUT',
    body: JSON.stringify({ ...change, version: post.version }),
  }).catch(() => null);
}

const minute = 'YYYY-MM-DDTHH:mm';

export function MobileSchedule({
  post,
  account,
  close,
  refresh,
}: {
  post: Schedule;
  account: string;
  close: () => void;
  refresh: () => void;
}) {
  const t = useT();
  const fetch = useFetch();
  const original = newDayjs(post.publishTime).format(minute);
  const [time, setTime] = useState(original);
  const [content, setContent] = useState(post.content);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const dirty = time !== original || content !== post.content;

  const save = async () => {
    if (busy || !dirty) return;
    // Keep the original seconds and DST offset when editing only the caption.
    const publishTime =
      time === original ? post.publishTime : newDayjs(time).valueOf();
    if (
      !Number.isFinite(publishTime) ||
      newDayjs(publishTime).format(minute) !== time ||
      publishTime <= Date.now() + 60000
    ) {
      setFailure(
        t(
          'schedule_time_invalid',
          'Choose a valid time more than one minute ahead.'
        )
      );
      return;
    }
    setBusy(true);
    const result = await changeSchedule(fetch, post, {
      action: 'save',
      content,
      publishTime,
    });
    setBusy(false);
    if (!result?.ok) {
      const data = await result?.json().catch((): null => null);
      setFailure(
        result?.status === 409
          ? t(
              'post_version_conflict',
              'This post changed on another device. Copy your edits and reopen the post to see the latest version.'
            )
          : typeof data?.message === 'string'
          ? data.message
          : t('post_save_failed', 'Could not save the post')
      );
      refresh();
      return;
    }
    refresh();
    close();
  };
  return (
    <div className="flex flex-col gap-4 text-post0-ink">
      <p className="text-sm text-post0-muted">
        <strong>{account}</strong> ·{' '}
        {t('only_this_destination', 'Changes apply only to this channel.')}
      </p>
      <label className="flex flex-col gap-2">
        {t('caption', 'Caption')}
        <textarea
          className="rounded-xl border border-post0-line p-3"
          rows={5}
          value={content}
          disabled={busy}
          onChange={(event) => setContent(event.target.value)}
        />
      </label>
      <label className="flex flex-col gap-2">
        {t('publish_time', 'Publish time')} ({getTimezone()})
        <input
          className="rounded-xl border border-post0-line p-3"
          type="datetime-local"
          value={time}
          disabled={busy}
          onChange={(event) => setTime(event.target.value)}
        />
      </label>
      {failure && (
        <p role="alert" className="text-post0-accent">
          {failure}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button
          secondary
          disabled={busy}
          onClick={async () => {
            if (
              !dirty ||
              (await deleteDialog(
                t(
                  'discard_changes_text',
                  "Anything you haven't saved will be lost."
                ),
                t('discard', 'Discard'),
                t('discard_post_title', 'Discard this post?'),
                t('keep_editing', 'Keep editing'),
                true
              ))
            )
              close();
          }}
        >
          {t('close', 'Close')}
        </Button>
        <Button
          disabled={busy || !dirty || !content.trim()}
          loading={busy}
          onClick={save}
        >
          {t('save_changes', 'Save changes')}
        </Button>
      </div>
    </div>
  );
}
