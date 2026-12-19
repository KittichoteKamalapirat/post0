'use client';

import { FC, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { ExternalLink } from 'lucide-react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import { ChannelAvatar } from '@post0/frontend/components/ui/channel.avatar.component';
import { useIntegrationList } from '@post0/frontend/components/launches/helpers/use.integration.list';
import { Integrations } from '@post0/frontend/components/launches/calendar.context';
import {
  channelDimClass,
  fieldTextareaClassName,
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
import {
  Inspiration,
  InspirationPatch,
  webUrl,
} from '@post0/frontend/components/inspiration/inspiration.types';
import {
  Cover,
  useVideoName,
} from '@post0/frontend/components/inspiration/inspiration.cover';

const labelClassName = 'text-[13px] leading-[1.3] font-[600] text-post0-ink';

// One video, opened. The note saves when the field loses focus and on every
// way out of the dialog (Done, the close button, Escape, a click outside),
// and a channel or the used mark saves the moment it is changed, so there is
// nothing to press to keep a change. A change the server refuses goes back
// to what it was, and the typed note stays in the field.
export const InspirationDetail: FC<{
  item: Inspiration;
  onChange: (patch: InspirationPatch) => Promise<boolean>;
  onRemove: () => void;
  close: () => void;
}> = ({ item, onChange, onRemove, close }) => {
  const t = useT();
  const toaster = useToaster();
  const name = useVideoName()(item);
  const { data: integrations } = useIntegrationList();
  const channels: Integrations[] = integrations ?? [];
  const link = webUrl(item.url);

  const [note, setNote] = useState(item.note ?? '');
  const [channelIds, setChannelIds] = useState(item.channelIds);
  const [used, setUsed] = useState(!!item.usedAt);
  const noteRef = useRef(note);
  const savedNote = useRef(item.note ?? '');
  const panel = useRef<HTMLDivElement>(null);

  const failed = () =>
    toaster.show(
      t('inspiration_change_failed', 'That change did not save. Try again.'),
      'warning'
    );

  const flushNote = async () => {
    const next = noteRef.current;
    if (next === savedNote.current) {
      return;
    }
    const before = savedNote.current;
    savedNote.current = next;
    if (!(await onChange({ note: next }))) {
      savedNote.current = before;
      failed();
    }
  };
  const flush = useRef(flushNote);
  flush.current = flushNote;

  // Keyboard focus moves into the dialog and comes back to the card that
  // opened it. Leaving by any route saves the note.
  useEffect(() => {
    const opener = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    return () => {
      void flush.current();
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus();
      }
    };
  }, []);

  const toggleChannel = async (id: string) => {
    const before = channelIds;
    const next = before.includes(id)
      ? before.filter((channel) => channel !== id)
      : [...before, id];
    setChannelIds(next);
    if (!(await onChange({ channelIds: next }))) {
      setChannelIds(before);
      failed();
    }
  };

  const toggleUsed = async () => {
    const before = used;
    setUsed(!before);
    if (!(await onChange({ used: !before }))) {
      setUsed(before);
      failed();
    }
  };

  const remove = async () => {
    await flushNote();
    onRemove();
  };

  const saved = new Date(item.createdAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div
      ref={panel}
      tabIndex={-1}
      role="group"
      aria-label={name}
      className="outline-none grid grid-cols-[220px_minmax(0,1fr)] gap-[24px] phone:grid-cols-1 phone:gap-[16px]"
    >
      <div className="aspect-[4/5] rounded-[12px] overflow-hidden phone:aspect-auto phone:h-[170px]">
        <Cover item={item} />
      </div>
      <div className="min-w-0 flex flex-col gap-[18px]">
        <div className="flex items-center gap-[10px] min-w-0 text-[13px] text-post0-muted">
          <PlatformIcon
            identifier={item.platform}
            size={29}
            className="shrink-0"
          />
          <span className="truncate">
            {!!item.author && `${item.author} · `}
            {t('inspiration_saved_on', 'Saved {{date}}', { date: saved })}
          </span>
        </div>
        <div className="flex flex-col gap-[8px]">
          <label htmlFor={`note-${item.id}`} className={labelClassName}>
            {t('inspiration_why_saved', 'Why you saved it')}
          </label>
          <textarea
            id={`note-${item.id}`}
            value={note}
            rows={4}
            placeholder={t(
              'inspiration_note_placeholder',
              'What do you want to borrow from this video?'
            )}
            onChange={(event) => {
              noteRef.current = event.target.value;
              setNote(event.target.value);
            }}
            onBlur={() => void flushNote()}
            className={clsx(
              fieldTextareaClassName,
              'w-full resize-y placeholder:text-post0-placeholder focus:border-post0-ink'
            )}
          />
        </div>
        <div className="flex flex-col gap-[10px]">
          <div className={labelClassName}>{t('channels', 'Channels')}</div>
          {channels.length === 0 ? (
            <p className="text-[13px] leading-[1.4] text-post0-muted">
              {t(
                'inspiration_no_channels',
                'Connect a channel to tag videos with it.'
              )}
            </p>
          ) : (
            <ul className="flex flex-wrap gap-x-[12px] gap-y-[14px]">
              {channels.map((channel) => {
                const on = channelIds.includes(channel.id);
                return (
                  <li key={channel.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => void toggleChannel(channel.id)}
                      className={clsx(
                        'w-[76px] flex flex-col items-center gap-[6px] rounded-[10px] p-[4px] text-center text-[11.5px] leading-[1.2] outline-none focus-visible:ring-2 focus-visible:ring-post0-ink',
                        on ? 'text-post0-ink font-[600]' : 'text-post0-muted'
                      )}
                    >
                      <ChannelAvatar
                        integration={channel}
                        on={on}
                        className={clsx(channelDimClass(channel))}
                      />
                      <span
                        className={clsx(
                          'max-w-full line-clamp-2 [overflow-wrap:anywhere]',
                          channelDimClass(channel)
                        )}
                      >
                        {channel.name}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-[10px] phone:contents">
          <div className="contents phone:grid phone:grid-cols-2 phone:gap-[10px]">
            {link && (
              <a
                href={link}
                target="_blank"
                rel="noreferrer"
                className={clsx(
                  pillOutlineClassName,
                  'inline-flex gap-[6px] h-[40px] px-[16px] text-[14px]'
                )}
              >
                {t('inspiration_open_video', 'Open video')}
                <ExternalLink size={14} aria-hidden />
              </a>
            )}
            <button
              type="button"
              onClick={() => void toggleUsed()}
              className={clsx(
                pillOutlineClassName,
                'inline-flex h-[40px] px-[16px] text-[14px]'
              )}
            >
              {used
                ? t('inspiration_mark_unused', 'Mark as not used')
                : t('inspiration_mark_used', 'Mark as used')}
            </button>
            <button
              type="button"
              onClick={() => void remove()}
              className="h-[40px] px-[14px] rounded-full text-[14px] font-[600] text-post0-accent outline-none hover:bg-post0-hover focus-visible:ring-2 focus-visible:ring-post0-ink phone:col-span-2"
            >
              {t('remove', 'Remove')}
            </button>
          </div>
          {/* the main action stays at the bottom of the screen on phones, past the 50px the modal keeps free there */}
          <div className="ms-auto phone:ms-0 phone:sticky phone:bottom-[-50px] phone:z-20 phone:bg-newBgColorInner phone:pt-[8px] phone:pb-[12px] phone:-mb-[12px]">
            <button
              type="button"
              onClick={() => {
                void flushNote();
                close();
              }}
              className={clsx(
                pillPrimaryClassName,
                'inline-flex h-[40px] px-[24px] text-[14px] phone:w-full'
              )}
            >
              {t('done', 'Done')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
