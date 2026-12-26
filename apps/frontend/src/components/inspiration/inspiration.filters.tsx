'use client';

import { FC } from 'react';
import clsx from 'clsx';
import { Search } from 'lucide-react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { SettingsPicker } from '@post0/frontend/components/design/settings-picker';
import { Integrations } from '@post0/frontend/components/launches/calendar.context';
import {
  InspirationFilters,
  PLATFORMS,
} from '@post0/frontend/components/inspiration/inspiration.types';

// "All channels" needs a value of its own, since the picker has no way to
// show an empty one.
const ALL_CHANNELS = 'all';

export const Chip: FC<{
  on: boolean;
  onClick: () => void;
  className?: string;
  children: string;
}> = ({ on, onClick, className, children }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={clsx(
      'shrink-0 whitespace-nowrap h-[34px] mobile:h-[40px] px-[14px] rounded-full border text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-post0-ink',
      on
        ? 'bg-post0-fill-strong border-post0-fill-strong font-[700] text-post0-ink'
        : 'bg-white border-post0-line font-[500] text-post0-ink hover:bg-post0-hover',
      className
    )}
  >
    {children}
  </button>
);

export const InspirationFilterBar: FC<{
  filters: Omit<InspirationFilters, 'search'>;
  search: string;
  channels: Integrations[];
  onPlatform: (platform: string | null) => void;
  onUnused: (unused: boolean) => void;
  onChannel: (channelId: string | null) => void;
  onSearch: (search: string) => void;
}> = ({
  filters,
  search,
  channels,
  onPlatform,
  onUnused,
  onChannel,
  onSearch,
}) => {
  const t = useT();
  const searchLabel = t('inspiration_search', 'Search saved videos');

  return (
    <div className="flex flex-wrap items-center gap-[8px]">
      <div className="flex gap-[8px] mobile:w-full mobile:overflow-x-auto mobile:p-[2px] mobile:-m-[2px]">
        <div
          role="group"
          aria-label={t('inspiration_filter_platform', 'Platform')}
          className="flex gap-[8px]"
        >
          <Chip on={filters.platform === null} onClick={() => onPlatform(null)}>
            {t('inspiration_all', 'All')}
          </Chip>
          {PLATFORMS.map((platform) => (
            <Chip
              key={platform.identifier}
              on={filters.platform === platform.identifier}
              onClick={() => onPlatform(platform.identifier)}
            >
              {platform.label}
            </Chip>
          ))}
        </div>
        <Chip on={filters.unused} onClick={() => onUnused(!filters.unused)}>
          {t('inspiration_not_used', 'Not used yet')}
        </Chip>
      </div>
      {channels.length > 0 && (
        <div className="w-[200px] mobile:w-auto mobile:flex-1 mobile:min-w-[140px]">
          <SettingsPicker
            fill
            label={t('inspiration_channel_filter', 'Channel')}
            value={filters.channelId ?? ALL_CHANNELS}
            options={[
              {
                value: ALL_CHANNELS,
                label: t('inspiration_all_channels', 'All channels'),
              },
              ...channels.map((channel) => ({
                value: channel.id,
                label: channel.name,
              })),
            ]}
            onChange={(next) => onChannel(next === ALL_CHANNELS ? null : next)}
          />
        </div>
      )}
      <label className="relative ms-auto w-[240px] mobile:ms-0 mobile:w-auto mobile:flex-1 mobile:min-w-[140px]">
        <span className="sr-only">{searchLabel}</span>
        <Search
          size={16}
          aria-hidden
          className="absolute start-[14px] top-1/2 -translate-y-1/2 text-post0-muted pointer-events-none"
        />
        <input
          type="search"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder={t('inspiration_search_placeholder', 'Search')}
          className="w-full h-[40px] ps-[38px] pe-[14px] rounded-full bg-white border border-post0-line text-[14px] text-post0-ink placeholder:text-post0-placeholder outline-none focus:border-post0-ink"
        />
      </label>
    </div>
  );
};
