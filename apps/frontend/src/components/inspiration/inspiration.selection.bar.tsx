'use client';

import { FC } from 'react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { CopyState } from '@post0/frontend/components/inspiration/use.inspiration.selection';

// The bar that appears once videos are ticked. On phones it sits above the
// tab bar.
export const SelectionBar: FC<{
  count: number;
  copyState: CopyState;
  onClear: () => void;
  onCopy: () => void;
}> = ({ count, copyState, onClear, onCopy }) => {
  const t = useT();
  const copyLabel =
    copyState === 'copied'
      ? t('inspiration_copied', 'Copied')
      : copyState === 'blocked'
        ? t('inspiration_copy_blocked', 'Copy blocked')
        : t('inspiration_copy_prompt', 'Copy prompt');

  return (
    <div className="fixed inset-x-0 bottom-[24px] z-[140] flex justify-center ps-[276px] pe-[12px] pointer-events-none mobile:ps-[12px] mobile:bottom-[calc(140px+env(safe-area-inset-bottom))]">
      <div
        role="region"
        aria-label={t('inspiration_selection', 'Selected videos')}
        className="pointer-events-auto max-w-full flex items-center gap-[12px] h-[52px] ps-[20px] pe-[8px] rounded-full bg-post0-ink text-white shadow-[0_8px_24px_rgba(36,43,46,0.28)]"
      >
        <span className="text-[14px] font-[600] tabular-nums whitespace-nowrap">
          {t('inspiration_selected_count', '{{count}} selected', { count })}
        </span>
        <button
          type="button"
          onClick={onClear}
          className="h-[36px] px-[8px] rounded-full text-[14px] text-white/80 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white"
        >
          {t('clear', 'Clear')}
        </button>
        <button
          type="button"
          onClick={onCopy}
          className="h-[38px] px-[18px] rounded-full bg-white text-[14px] font-[600] text-post0-ink whitespace-nowrap outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-post0-ink"
        >
          {copyLabel}
        </button>
        <span role="status" className="sr-only">
          {copyState === 'idle' ? '' : copyLabel}
        </span>
      </div>
    </div>
  );
};
