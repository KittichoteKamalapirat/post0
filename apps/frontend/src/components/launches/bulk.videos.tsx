'use client';

import React, { FC, useCallback, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useFormClose, useModals } from '@post0/frontend/components/layout/new-modal';
import { useCalendar } from '@post0/frontend/components/launches/calendar.context';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import { Button } from '@post0/react/form/button';
import { Select } from '@post0/react/form/select';
import { makeId } from '@post0/nestjs-libraries/services/make.is';
import {
  MediaBox,
  mediaLibrarySize,
} from '@post0/frontend/components/media/media.component';
import { fromUtc } from '@post0/frontend/components/layout/set.timezone';
import {
  ModalActions,
  fieldTextareaClassName,
  pillOutlineClassName,
} from '@post0/frontend/components/design/primitives';

type BulkVideo = {
  id: string;
  path: string;
  alt?: string;
  thumbnail?: string;
  thumbnailTimestamp?: number;
  caption: string;
  // the UTC date it was scheduled for, once saved
  scheduledAt?: string;
};

// The editor stores captions as HTML paragraphs
export const captionHtml = (caption: string) =>
  caption
    .split('\n')
    .map((line) =>
      line.replace(
        /[&<>]/g,
        (character) =>
          ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
          }[character]!)
      )
    )
    .map((line) => `<p>${line}</p>`)
    .join('');

const captionText = (html: string) =>
  (html || '')
    .replace(/<\/p>\s*<p>/g, '\n')
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();

// Several videos at once: each one goes to the channels of a set, with the
// set's per-channel settings, at the next free posting slot.
const BulkVideosModal: FC<{
  sets: { id: string; name: string; content: unknown }[];
  onDone: () => void;
}> = ({ sets, onDone }) => {
  const t = useT();
  const fetch = useFetch();
  const modals = useModals();
  const toaster = useToaster();
  const [setId, setSetId] = useState(sets[0]?.id);
  const [videos, setVideos] = useState<BulkVideo[]>([]);
  const [saving, setSaving] = useState(false);

  const pending = videos.filter((video) => !video.scheduledAt);
  const requestClose = useFormClose(
    modals.closeCurrent,
    pending.length > 0,
    saving
  );

  const template = useMemo(() => {
    const content = sets.find((item) => item.id === setId)?.content;
    return JSON.parse(typeof content === 'string' ? content : '{}');
  }, [sets, setId]);
  const templatePosts: any[] = useMemo(() => template.posts || [], [template]);
  const defaultCaption = captionText(templatePosts[0]?.value?.[0]?.content);

  const chooseVideos = useCallback(() => {
    modals.openModal({
      title: t('media_library', 'Media Library'),
      askClose: false,
      closeOnEscape: true,
      fullScreen: true,
      size: mediaLibrarySize(),
      height: mediaLibrarySize(),
      children: (closeLibrary) => (
        <MediaBox
          type="video"
          closeModal={closeLibrary}
          setMedia={(media) =>
            setVideos((current) => [
              ...current,
              ...media
                .filter(
                  (item) => !current.some((video) => video.id === item.id)
                )
                .map((item: any) => ({
                  id: item.id,
                  path: item.path,
                  alt: item.alt,
                  thumbnail: item.thumbnail,
                  thumbnailTimestamp: item.thumbnailTimestamp,
                  caption: defaultCaption,
                })),
            ])
          }
        />
      ),
    });
  }, [defaultCaption, modals, t]);

  const postsFor = useCallback(
    (video: BulkVideo) => {
      const group = makeId(10);
      return templatePosts.map((post) => ({
        integration: { id: post.integration.id },
        group,
        settings: { ...post.settings },
        value: [
          {
            content: captionHtml(video.caption),
            delay: 0,
            image: [
              {
                id: video.id,
                path: video.path,
                alt: video.alt,
                thumbnail: video.thumbnail,
                thumbnailTimestamp: video.thumbnailTimestamp,
              },
            ],
          },
        ],
      }));
    },
    [templatePosts]
  );

  // Shows the server's reason, like the composer does (402 opens billing)
  const showError = useCallback(
    async (response: Response) => {
      if (response.status === 402) return;
      const { message } = await response.json().catch(() => ({}));
      toaster.show(
        typeof message === 'string'
          ? message
          : t('post_save_failed', 'Could not save the post'),
        'warning'
      );
    },
    [t, toaster]
  );

  const schedule = useCallback(async () => {
    setSaving(true);
    const toSave = videos.filter((video) => !video.scheduledAt);

    // check every video before saving any, so a bad one doesn't leave
    // the rest half scheduled
    for (const video of toSave) {
      const valid = await fetch('/posts/valid', {
        method: 'POST',
        body: JSON.stringify({ type: 'schedule', posts: postsFor(video) }),
      });
      if (!valid.ok) {
        await showError(valid);
        setSaving(false);
        return;
      }
    }

    for (const video of toSave) {
      const { date } = await (await fetch('/posts/find-slot')).json();
      const response = await fetch('/posts', {
        method: 'POST',
        body: JSON.stringify({
          type: 'schedule',
          shortLink: false,
          tags: template.tags || [],
          date,
          posts: postsFor(video),
        }),
      });
      if (!response.ok) {
        await showError(response);
        setSaving(false);
        onDone();
        return;
      }
      setVideos((current) =>
        current.map((item) =>
          item.id === video.id ? { ...item, scheduledAt: date } : item
        )
      );
    }
    setSaving(false);
    onDone();
    toaster.show(t('videos_scheduled', 'Videos scheduled'), 'success');
    modals.closeCurrent();
  }, [modals, fetch, onDone, postsFor, showError, t, template, toaster, videos]);

  return (
    <div className="flex flex-col gap-[20px]">
      <p className="text-[14px] text-post0-muted">
        {t(
          'bulk_videos_explainer',
          'Each video goes to the channels in the set, with the set’s settings, at your next free posting time.'
        )}
      </p>
      <Select
        label={t('set', 'Set')}
        name="set"
        disableForm={true}
        hideErrors={true}
        value={setId}
        disabled={saving}
        onChange={(e) => setSetId(e.target.value)}
      >
        {sets.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </Select>

      <div className="flex flex-col gap-[12px]">
        {videos.map((video, index) => (
          <div
            key={video.id}
            className="flex gap-[12px] rounded-[12px] border border-post0-line p-[12px]"
          >
            <video
              src={video.path}
              muted
              playsInline
              preload="metadata"
              className="h-[96px] w-[54px] shrink-0 rounded-[8px] bg-post0-fill object-cover"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-[8px]">
              <textarea
                aria-label={t('caption_number', 'Caption {{number}}', {
                  number: index + 1,
                })}
                value={video.caption}
                disabled={saving || !!video.scheduledAt}
                onChange={(e) =>
                  setVideos((current) =>
                    current.map((item) =>
                      item.id === video.id
                        ? { ...item, caption: e.target.value }
                        : item
                    )
                  )
                }
                rows={3}
                className={clsx(fieldTextareaClassName, 'w-full resize-y')}
              />
              <div className="flex items-center justify-between text-[13px] text-post0-muted">
                <span>
                  {video.scheduledAt
                    ? `${t('scheduled_for', 'Scheduled for')} ${fromUtc(
                        video.scheduledAt
                      ).format('ddd D MMM, HH:mm')}`
                    : t('next_free_time', 'Next free posting time')}
                </span>
                {!video.scheduledAt && !saving && (
                  <button
                    type="button"
                    className="underline underline-offset-4"
                    onClick={() =>
                      setVideos((current) =>
                        current.filter((item) => item.id !== video.id)
                      )
                    }
                  >
                    {t('remove', 'Remove')}
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={chooseVideos}
          disabled={saving || !templatePosts.length}
          className={clsx(
            pillOutlineClassName,
            'h-[40px] self-start px-[18px] text-[14px]'
          )}
        >
          {t('choose_videos', 'Choose videos')}
        </button>
      </div>

      <ModalActions>
        <Button type="button" secondary onClick={requestClose} disabled={saving}>
          {t('cancel', 'Cancel')}
        </Button>
        <Button
          type="button"
          onClick={schedule}
          loading={saving}
          disabled={
            !pending.length ||
            !templatePosts.length ||
            pending.some((video) => !video.caption.trim())
          }
        >
          {t('schedule_videos', 'Schedule {{count}} videos', {
            count: pending.length,
          })}
        </Button>
      </ModalActions>
    </div>
  );
};

export const BulkVideos: FC = () => {
  const t = useT();
  const modal = useModals();
  const toaster = useToaster();
  const { sets, reloadCalendarView } = useCalendar();

  const open = useCallback(() => {
    if (!sets.length) {
      toaster.show(
        t(
          'bulk_videos_needs_set',
          'Save a set first: create a post with your channels and settings, then choose Save as set. Bulk scheduling uses it for every video.'
        ),
        'warning'
      );
      return;
    }
    modal.openModal({
      title: t('bulk_add_videos', 'Schedule several videos'),
      closeOnClickOutside: false,
      closeOnEscape: true,
      size: '720px',
      children: (
        <BulkVideosModal
          sets={sets}
          onDone={reloadCalendarView}
        />
      ),
    });
  }, [modal, reloadCalendarView, sets, t, toaster]);

  return (
    <button
      type="button"
      onClick={open}
      title={t('bulk_add_videos', 'Schedule several videos')}
      className={clsx(
        pillOutlineClassName,
        'h-[40px] shrink-0 px-[14px] text-[14px]'
      )}
    >
      {t('bulk', 'Bulk')}
    </button>
  );
};
