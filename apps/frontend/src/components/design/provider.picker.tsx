'use client';

import { FC } from 'react';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  ProviderPickerItem,
  ProviderPickerProps,
} from '@gitroom/frontend/components/design/types';
import {
  Chevron,
  Eyebrow,
  GroupedCard,
  Headline,
  Lede,
  platformIcon,
} from '@gitroom/frontend/components/design/primitives';

// What each destination publishes, shown under its name. Platforms missing
// here show their name alone.
const subtitles: Record<string, string> = {
  tiktok: 'Short videos',
  youtube: 'Videos and Shorts',
  instagram: 'Business account via Facebook',
  'instagram-standalone': 'Reels and posts',
  x: 'Posts and threads',
  linkedin: 'Personal profile',
  'linkedin-page': 'Company page',
  facebook: 'Pages',
  threads: 'Posts',
  pinterest: 'Pins to your boards',
  bluesky: 'Posts',
  reddit: 'Posts to subreddits',
  mastodon: 'Posts',
  discord: 'Channel messages',
  telegram: 'Channel messages',
  slack: 'Channel messages',
  gmb: 'Business profile updates',
  google_my_business: 'Business profile updates',
  wordpress: 'Blog posts',
  medium: 'Articles',
  devto: 'Articles',
  hashnode: 'Articles',
};

const PlatformRow: FC<{ item: ProviderPickerItem; separated: boolean }> = ({
  item,
  separated,
}) => {
  const t = useT();
  const subtitle = subtitles[item.identifier];
  return (
    <button
      type="button"
      onClick={item.onSelect}
      {...(item.toolTip
        ? { 'data-tooltip-id': 'tooltip', 'data-tooltip-content': item.toolTip }
        : {})}
      className="group relative w-full h-[64px] flex items-center gap-[14px] ps-[16px] pe-[16px] text-start outline-none transition-colors hover:bg-[var(--post0-row-hover)] active:bg-[var(--post0-fill)] focus-visible:bg-[var(--post0-row-hover)]"
    >
      {separated && (
        <span
          aria-hidden="true"
          className="absolute top-0 start-[70px] end-0 h-px bg-[var(--post0-hair)]"
        />
      )}
      <img
        src={platformIcon(item.identifier)}
        alt=""
        className={clsx(
          'w-[40px] h-[40px] shrink-0 object-contain',
          item.identifier !== 'youtube' &&
            item.identifier !== 'google_my_business' &&
            'rounded-full'
        )}
      />
      <span className="flex-1 min-w-0 flex flex-col">
        <span className="text-[16px] leading-[1.25] font-[600] text-[var(--post0-ink)] truncate">
          {item.name}
        </span>
        {!!subtitle && (
          <span className="text-[13px] leading-[1.35] text-[var(--post0-muted)] truncate">
            {t(`platform_subtitle_${item.identifier}`, subtitle)}
          </span>
        )}
      </span>
      <Chevron className="shrink-0 text-[var(--post0-chevron)] transition-transform group-hover:translate-x-[2px]" />
    </button>
  );
};

export const ProviderPicker: FC<ProviderPickerProps> = ({
  items,
  isMobile,
}) => {
  const t = useT();

  if (isMobile) {
    return (
      <div className="min-h-screen w-full bg-[var(--post0-canvas)] text-[var(--post0-ink)]">
        <div className="mx-auto max-w-[520px] px-[20px] pt-[44px] pb-[48px]">
          <Eyebrow className="text-[var(--post0-muted)]">
            {t('connect_channels_eyebrow', 'Connect')}
          </Eyebrow>
          <Headline className="mt-[12px]">
            {t('connect_channels_title', 'Connect your channels')}
          </Headline>
          <Lede className="mt-[12px]">
            {t(
              'connect_channels_lede',
              'Pick a platform and sign in. You come right back here when it is done.'
            )}
          </Lede>
          <GroupedCard className="mt-[28px]">
            {items.map((item, index) => (
              <PlatformRow
                key={item.identifier}
                item={item}
                separated={index > 0}
              />
            ))}
          </GroupedCard>
        </div>
      </div>
    );
  }

  return (
    <div className="w-[640px] max-w-full flex flex-col gap-[20px] text-[var(--post0-ink)]">
      <Lede className="-mt-[10px]">
        {t('add_channel_lede', 'Choose where your posts should go.')}
      </Lede>
      <GroupedCard className="grid grid-cols-2">
        {items.map((item, index) => (
          <div
            key={item.identifier}
            className={clsx(
              index % 2 === 0 && 'border-e border-[var(--post0-hair)]'
            )}
          >
            <PlatformRow item={item} separated={index > 1} />
          </div>
        ))}
      </GroupedCard>
    </div>
  );
};
