'use client';

import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import { FC, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { hasExtension } from '@post0/helpers/utils/has.extension';
import { useT } from '@post0/react/translation/get.transation.service.client';
import type { SelectedIntegrations } from '@post0/frontend/components/new-launch/store';
import {
  formatVideoDuration,
  readVideoDuration,
} from '@post0/frontend/components/new-launch/video-duration';

type DurationState =
  | { status: 'loading' }
  | { status: 'ready'; seconds: number }
  | { status: 'error' };

const StatusIcon: FC<{ status: 'valid' | 'invalid' | 'pending' }> = ({
  status,
}) => (
  <span
    aria-hidden="true"
    className={clsx(
      'flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white',
      status === 'valid' && 'bg-emerald-500',
      status === 'invalid' && 'bg-red-500',
      status === 'pending' && 'bg-newSep'
    )}
  >
    {status === 'valid' ? '✓' : status === 'invalid' ? '!' : '…'}
  </span>
);

export const MediaCompatibilitySummary: FC<{
  media: Array<{ id: string; path: string }>;
  integrations: SelectedIntegrations[];
}> = ({ media, integrations }) => {
  const t = useT();
  const videos = useMemo(
    () => media.filter((item) => hasExtension(item.path, 'mp4')),
    [media]
  );
  const videoPath = videos[0]?.path;
  const [duration, setDuration] = useState<DurationState>({
    status: 'loading',
  });
  const tiktokAccounts = integrations.filter(
    ({ integration }) => integration.identifier === 'tiktok'
  );

  useEffect(() => {
    let active = true;

    if (!videoPath) {
      setDuration({ status: 'loading' });
      return () => {
        active = false;
      };
    }

    setDuration({ status: 'loading' });
    readVideoDuration(videoPath)
      .then((seconds) => {
        if (active) setDuration({ status: 'ready', seconds });
      })
      .catch(() => {
        if (active) setDuration({ status: 'error' });
      });

    return () => {
      active = false;
    };
  }, [videoPath]);

  if (!videoPath || tiktokAccounts.length === 0) return null;

  const hasMultipleMedia = media.length > 1;
  const failedAccount = tiktokAccounts.find(({ runtime }) => {
    const maximumSeconds = runtime?.videoDuration?.maximumSeconds;
    return (
      duration.status === 'ready' &&
      typeof maximumSeconds === 'number' &&
      duration.seconds > maximumSeconds
    );
  });
  const hasCapabilityError = tiktokAccounts.some(
    ({ runtime }) => runtime?.videoDuration?.status === 'error'
  );
  const stillChecking =
    duration.status === 'loading' ||
    tiktokAccounts.some(
      ({ runtime }) =>
        !runtime?.videoDuration || runtime.videoDuration.status === 'loading'
    );
  const isInvalid =
    hasMultipleMedia ||
    !!failedAccount ||
    hasCapabilityError ||
    duration.status === 'error';

  const headline = hasMultipleMedia
    ? t('tiktok_one_video_summary', 'TikTok supports one video per post')
    : failedAccount
    ? t(
        'tiktok_duration_exceeds_limit_summary',
        "Video duration exceeds this TikTok account's limit"
      )
    : hasCapabilityError || duration.status === 'error'
    ? t(
        'tiktok_duration_check_failed_summary',
        'TikTok video limit could not be checked'
      )
    : stillChecking
    ? t('checking_tiktok_video_duration', 'Checking TikTok video duration…')
    : t(
        'tiktok_duration_checked_summary',
        "Video duration fits TikTok's limit"
      );

  return (
    <div
      role="status"
      className={clsx(
        'min-w-[260px] max-w-[680px] flex-1 rounded-[8px] border px-[10px] py-[8px]',
        isInvalid && 'border-red-500/30 bg-red-500/10',
        !isInvalid && stillChecking && 'border-newColColor bg-newBgColorInner',
        !isInvalid &&
          !stillChecking &&
          'border-emerald-500/30 bg-emerald-500/10'
      )}
    >
      <div className="flex items-center gap-[6px] text-[12px] font-[600] text-textColor">
        <StatusIcon
          status={isInvalid ? 'invalid' : stillChecking ? 'pending' : 'valid'}
        />
        <span>{headline}</span>
      </div>
      <div className="mt-[6px] flex flex-wrap gap-[6px]">
        {integrations.map(({ integration, runtime }) => {
          const isTikTok = integration.identifier === 'tiktok';
          const maximumSeconds = runtime?.videoDuration?.maximumSeconds;
          const accountInvalid =
            isTikTok &&
            (hasMultipleMedia ||
              runtime?.videoDuration?.status === 'error' ||
              (duration.status === 'ready' &&
                typeof maximumSeconds === 'number' &&
                duration.seconds > maximumSeconds));
          const accountLabel = isTikTok
            ? duration.status === 'ready' && typeof maximumSeconds === 'number'
              ? `${formatVideoDuration(
                  duration.seconds
                )} / ${formatVideoDuration(maximumSeconds)} ${t(
                  'video_limit',
                  'limit'
                )}`
              : runtime?.videoDuration?.status === 'error'
              ? t('limit_unavailable', 'Limit unavailable')
              : t('checking_limit', 'Checking limit…')
            : t('account_included', 'Included');

          return (
            <div
              key={integration.id}
              className={clsx(
                'flex items-center gap-[5px] rounded-full border px-[7px] py-[3px] text-[10px] text-textColor',
                accountInvalid
                  ? 'border-red-500/30 bg-red-500/10'
                  : 'border-newColColor bg-newBgColorInner'
              )}
            >
              <PlatformIcon
                identifier={integration.identifier}
                size={20}
                tileClassName="rounded-full"
              />
              <span className="font-[600]">
                {integration.display || integration.identifier}
              </span>
              <span className="text-newTextColor/60">{accountLabel}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
