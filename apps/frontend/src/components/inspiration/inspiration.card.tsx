'use client';

import { FC } from 'react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import { Integrations } from '@post0/frontend/components/launches/calendar.context';
import { Inspiration } from '@post0/frontend/components/inspiration/inspiration.types';
import {
  Cover,
  useVideoName,
} from '@post0/frontend/components/inspiration/inspiration.cover';

const MAX_TAGS = 3;

export const InspirationCard: FC<{
  item: Inspiration;
  channels: Map<string, Integrations>;
  selected: boolean;
  onOpen: () => void;
  onToggle: () => void;
}> = ({ item, channels, selected, onOpen, onToggle }) => {
  const t = useT();
  const name = useVideoName()(item);
  const tags = item.channelIds
    .map((id) => channels.get(id))
    .filter((channel): channel is Integrations => !!channel);

  return (
    <li className="min-w-0 flex flex-col gap-[10px]">
      <div className="relative">
        <button
          type="button"
          onClick={onOpen}
          aria-label={t('inspiration_open_video_details', 'Open {{name}}', {
            name,
          })}
          className="block w-full aspect-[4/5] rounded-[12px] overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-post0-ink focus-visible:ring-offset-2"
        >
          <Cover item={item} />
        </button>
        <button
          type="button"
          aria-pressed={selected}
          aria-label={t('inspiration_select_video', 'Select {{name}}', {
            name,
          })}
          onClick={onToggle}
          className="group absolute top-0 start-0 w-[44px] h-[44px] flex items-center justify-center outline-none"
        >
          <span
            className={clsx(
              'w-[26px] h-[26px] rounded-full border-2 border-white flex items-center justify-center shadow-[0_0_0_1px_rgba(36,43,46,0.3)] transition-colors group-focus-visible:ring-2 group-focus-visible:ring-post0-ink group-focus-visible:ring-offset-2',
              selected ? 'bg-post0-ink text-white' : 'bg-white/90 text-transparent'
            )}
          >
            <Check size={14} strokeWidth={3} aria-hidden />
          </span>
        </button>
        {!!item.usedAt && (
          <span className="absolute top-[10px] end-[10px] h-[24px] px-[9px] rounded-full bg-white text-[12px] leading-[24px] font-[700] text-post0-green-ink pointer-events-none">
            {t('inspiration_used', 'Used')}
          </span>
        )}
      </div>
      <div className="flex items-start gap-[10px] min-w-0">
        <PlatformIcon
          identifier={item.platform}
          size={29}
          className="shrink-0"
        />
        <div className="min-w-0 flex-1">
          <div className="text-[14px] leading-[1.3] font-[700] text-post0-ink line-clamp-2 [overflow-wrap:anywhere]">
            {name}
          </div>
          {!!item.author && (
            <div className="text-[12.5px] leading-[1.35] text-post0-muted truncate">
              @{item.author}
            </div>
          )}
        </div>
      </div>
      {item.note ? (
        <p className="text-[13.5px] leading-[1.4] text-post0-ink line-clamp-3 [overflow-wrap:anywhere]">
          {item.note}
        </p>
      ) : (
        <p className="text-[13.5px] leading-[1.4] text-post0-muted">
          {t('inspiration_no_note', 'No note')}
        </p>
      )}
      {tags.length > 0 && (
        <ul className="flex flex-wrap gap-[6px]">
          {tags.slice(0, MAX_TAGS).map((tag) => (
            <li
              key={tag.id}
              className="max-w-full h-[24px] px-[10px] rounded-full bg-post0-fill text-[12px] leading-[24px] text-post0-ink truncate"
            >
              {tag.name}
            </li>
          ))}
          {tags.length > MAX_TAGS && (
            <li className="h-[24px] px-[10px] rounded-full bg-post0-fill text-[12px] leading-[24px] text-post0-muted">
              +{tags.length - MAX_TAGS}
            </li>
          )}
        </ul>
      )}
    </li>
  );
};
