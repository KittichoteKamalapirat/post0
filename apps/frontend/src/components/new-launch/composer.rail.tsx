'use client';

import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import React, { FC, useMemo, useState } from 'react';
import clsx from 'clsx';
import { capitalize } from 'lodash';
import { useShallow } from 'zustand/react/shallow';
import { useLaunchStore } from '@post0/frontend/components/new-launch/store';
import { Providers } from '@post0/frontend/components/new-launch/providers/show.all.providers';
import { getProviderSettingsMeta } from '@post0/frontend/components/new-launch/providers/high.order.provider';
import {
  captionLength,
  captionText,
  isVideo,
  needsText,
  NO_MEDIA,
  useComposerChannel,
  useMainValues,
  useMediaInfo,
} from '@post0/frontend/components/new-launch/composer.steps';
import { formatVideoDuration } from '@post0/frontend/components/new-launch/video-duration';
import { useMediaDirectory } from '@post0/react/helpers/use.media.directory';
import { useT } from '@post0/react/translation/get.transation.service.client';

export interface Check {
  // the channel the check is about, when it is about one
  title?: string;
  label: string;
  detail?: string;
  // a bad check stays amber, like a task, until a save has been tried
  level: 'ok' | 'warn' | 'bad';
  // the channel whose row fixes it
  channel?: string;
}

// what still stands between the post and the schedule button
export const usePreflight = (): Check[] => {
  const t = useT();
  const { selected, global, internal, channelState, chars } = useLaunchStore(
    useShallow((s) => ({
      selected: s.selectedIntegrations,
      global: s.global,
      internal: s.internal,
      channelState: s.channelState,
      chars: s.chars,
    }))
  );
  const { values } = useMainValues();
  const media = values[0]?.media || NO_MEDIA;
  const info = useMediaInfo(media);

  return useMemo(() => {
    const checks: Check[] = [];
    const shared = captionText(values[0]?.content);

    if (!selected.length) {
      checks.push({
        label: t('pick_a_channel', 'Pick a channel'),
        level: 'bad',
      });
    }
    if (!media.length && !shared) {
      checks.push({
        label: t('add_media_or_a_caption', 'Add media or a caption'),
        level: 'bad',
      });
    }

    const first = info[0];
    if (first?.duration !== undefined) {
      checks.push({
        label: t('video_length', 'Video length'),
        detail: formatVideoDuration(first.duration),
        level: 'ok',
      });
    }

    const fits: Array<{ max: number; length: number }> = [];
    for (const { integration } of selected) {
      const meta = getProviderSettingsMeta(
        Providers.find((p) => p.identifier === integration.identifier)
          ?.component
      );
      const settings = channelState[integration.id]?.settings || {};

      if (first?.width && first?.height && meta?.mediaFit) {
        const fit = meta.mediaFit(
          {
            width: first.width,
            height: first.height,
            video: first.video,
            duration: first.duration,
          },
          media.length,
          settings
        );
        if (
          fit.status === 'rejected' ||
          fit.status === 'cropped' ||
          fit.status === 'bars'
        ) {
          checks.push({
            title: integration.name,
            label: fit.message,
            level: fit.status === 'rejected' ? 'bad' : 'warn',
            channel: integration.id,
          });
        }
      }

      const own = internal.find((p) => p.integration.id === integration.id)
        ?.integrationValue?.[0]?.content;
      // counted like the editor's counter, per channel
      const length = captionLength(integration.identifier, own ?? global[0]?.content);
      const max = chars[integration.id];
      if (max && length > max) {
        checks.push({
          title: integration.name,
          label: t('caption_too_long', 'Caption too long'),
          detail: `${length.toLocaleString()} / ${max.toLocaleString()}`,
          level: 'bad',
          channel: integration.id,
        });
      } else if (max) {
        fits.push({ max, length });
      }

      const missing = channelState[integration.id]?.missing || [];
      if (missing.length) {
        checks.push({
          title: integration.name,
          label: capitalize(needsText(missing, settings, meta?.fieldLabels)),
          level: 'bad',
          channel: integration.id,
        });
      }
    }

    if (shared && fits.length === selected.length && fits.length) {
      // the channel with the least room, as the editor's counter shows
      const tight = fits.reduce((a, b) => (b.max < a.max ? b : a));
      checks.push({
        label: t('caption_fits', 'Caption fits'),
        detail: `${tight.length.toLocaleString()} / ${tight.max.toLocaleString()}`,
        level: 'ok',
      });
    }
    if (shared && !shared.includes('#')) {
      checks.push({
        label: t('no_hashtags', 'No hashtags'),
        detail: t('optional', 'Optional'),
        level: 'warn',
      });
    }

    return checks;
  }, [selected, values, global, internal, channelState, chars, info]);
};

const Mark: FC<{ level: Check['level'] }> = ({ level }) => (
  <span
    className={clsx(
      'w-[16px] h-[16px] shrink-0 rounded-full flex items-center justify-center text-[10px] font-[700]',
      level === 'ok' && 'bg-[rgba(47,138,91,0.12)] text-post0-green',
      level === 'warn' && 'bg-[rgba(183,121,31,0.14)] text-post0-amber',
      level === 'bad' && 'bg-[rgba(209,51,61,0.12)] text-post0-accent'
    )}
  >
    {level === 'ok' ? (
      <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
        <path
          d="M2 5.2l2 2 4-4.4"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ) : (
      '!'
    )}
  </span>
);

const Checks: FC<{ checks: Check[]; attempted: boolean }> = ({
  checks,
  attempted,
}) => {
  const t = useT();
  const setOpenChannel = useLaunchStore((s) => s.setOpenChannel);
  const choose = (id: string) => {
    setOpenChannel(id);
    document
      .getElementById(`channel-row-${id}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  if (!checks.length) {
    return null;
  }

  return (
    <div className="bg-white border border-post0-hair rounded-[20px] px-[14px] py-[12px] flex flex-col gap-[10px]">
      {checks.map((check) => {
        // red is for a save that was tried, before that it is a to-do
        const level =
          check.level === 'bad' && !attempted ? 'warn' : check.level;
        return (
          <div
            key={`${check.channel}-${check.label}`}
            className="flex items-start gap-[8px] text-[12.5px] leading-[1.4]"
          >
            <span className="mt-[1px]">
              <Mark level={level} />
            </span>
            <div className="min-w-0 flex-1">
              {check.title && (
                <div className="font-[600] truncate">{check.title}</div>
              )}
              <div
                className={clsx(
                  check.title && 'text-post0-muted',
                  level === 'bad' && 'text-post0-accent'
                )}
              >
                {check.label}
              </div>
            </div>
            {check.detail && (
              <span className="ms-auto shrink-0 text-post0-muted font-[400] tabular-nums">
                {check.detail}
              </span>
            )}
            {check.level === 'bad' && check.channel && (
              <button
                type="button"
                onClick={() => choose(check.channel!)}
                className="ms-auto shrink-0 font-[600] underline underline-offset-2"
              >
                {t('fix_it', 'Fix')}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};

const Tab: FC<{ id: string; on: boolean; onClick: () => void }> = ({
  id,
  on,
  onClick,
}) => {
  const channel = useComposerChannel(id);
  if (!channel) {
    return null;
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        'h-[34px] px-[10px] rounded-full flex items-center gap-[6px] text-[12px] font-[500] shrink-0',
        on
          ? 'bg-white text-post0-ink shadow-[0_0_0_1px_var(--post0-line)]'
          : 'text-post0-muted hover:text-post0-ink'
      )}
    >
      <PlatformIcon
        identifier={channel.integration.identifier}
        size={20}
        tileClassName="rounded-[4px]"
      />
      {channel.brief.format}
    </button>
  );
};

const Screen: FC<{ id: string }> = ({ id }) => {
  const t = useT();
  const mediaDirectory = useMediaDirectory();
  const channel = useComposerChannel(id);
  if (!channel) {
    return null;
  }
  const first = channel.media[0];
  const caption = !channel.brief.captionHidden && channel.caption;

  return (
    <div className="w-full h-full rounded-[32px] relative overflow-hidden bg-[linear-gradient(170deg,#f1e1c6,#c79a64_45%,#6e4426)]">
      {first &&
        (isVideo(first.path) ? (
          <video
            key={first.path}
            src={mediaDirectory.set(first.path)}
            className="absolute inset-0 w-full h-full object-cover"
            autoPlay
            muted
            loop
            playsInline
          />
        ) : (
          <img
            src={mediaDirectory.set(first.path)}
            className="absolute inset-0 w-full h-full object-cover"
            alt=""
          />
        ))}
      {!first && (
        <div className="absolute inset-0 bg-white px-[18px] pt-[56px] text-[13px] leading-[1.45] text-post0-ink whitespace-pre-wrap break-words">
          <b className="block mb-[6px]">{channel.integration.name}</b>
          {channel.caption || (
            <span className="text-post0-muted">
              {t('your_caption_shows_here', 'Your caption shows here.')}
            </span>
          )}
        </div>
      )}
      {first && (
        <div className="absolute start-[12px] end-[40px] bottom-[14px] text-white text-[11.5px] leading-[1.35] [text-shadow:0_1px_2px_rgba(0,0,0,0.4)]">
          <b className="block mb-[3px]">@{channel.integration.name}</b>
          {caption && <span className="line-clamp-4">{caption}</span>}
        </div>
      )}
    </div>
  );
};

export const ComposerRail: FC<{ checks: Check[]; attempted?: boolean }> = ({
  checks,
  attempted = false,
}) => {
  const ids = useLaunchStore(
    useShallow((s) => s.selectedIntegrations.map((p) => p.integration.id))
  );
  const [tab, setTab] = useState<string | null>(null);
  const active = ids.includes(tab || '') ? tab! : ids[0];

  return (
    <aside className="w-[340px] shrink-0 sticky top-0 self-start flex flex-col gap-[14px] mobile:static mobile:w-auto">
      {!!active && (
        <>
          <div className="flex gap-[6px] justify-center flex-wrap">
            {ids.map((id) => (
              <Tab
                key={id}
                id={id}
                on={id === active}
                onClick={() => setTab(id)}
              />
            ))}
          </div>
          <div className="w-[260px] h-[520px] mobile:w-[200px] mobile:h-[400px] rounded-[40px] bg-[#111] p-[9px] self-center shadow-[0_18px_40px_rgba(36,43,46,0.14)]">
            <Screen id={active} />
          </div>
        </>
      )}
      <Checks checks={checks} attempted={attempted} />
    </aside>
  );
};

export const leftCount = (checks: Check[]) =>
  checks.filter((c) => c.level === 'bad').length;

// The composer's action bar says, next to its buttons, whether the post is
// ready, and jumps to the first thing still to fix.
export const ActionStatus: FC<{ checks: Check[]; attempted: boolean }> = ({
  checks,
  attempted,
}) => {
  const t = useT();
  const setOpenChannel = useLaunchStore((s) => s.setOpenChannel);
  const bad = checks.filter((c) => c.level === 'bad');

  if (!checks.length) {
    return null;
  }

  if (!bad.length) {
    return (
      <div className="flex items-center gap-[8px] text-[13px] text-post0-muted mobile:hidden">
        <Mark level="ok" />
        {t('ready_to_post', 'Ready to post')}
      </div>
    );
  }

  const first = bad[0];
  const jump = () => {
    if (first.channel) {
      setOpenChannel(first.channel);
      document
        .getElementById(`channel-row-${first.channel}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <button
      type="button"
      onClick={jump}
      className={clsx(
        'flex items-center gap-[8px] min-w-0 text-[13px] text-start mobile:hidden',
        attempted ? 'text-post0-accent' : 'text-post0-ink'
      )}
    >
      <Mark level={attempted ? 'bad' : 'warn'} />
      <span className="truncate">
        <span className="font-[600]">
          {bad.length === 1
            ? t('one_thing_to_fix', '1 thing to fix')
            : `${bad.length} ${t('things_to_fix', 'things to fix')}`}
        </span>
        {first.title ? ` · ${first.title}: ${first.label}` : ` · ${first.label}`}
      </span>
    </button>
  );
};
