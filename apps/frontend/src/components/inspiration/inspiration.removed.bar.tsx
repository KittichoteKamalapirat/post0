'use client';

import { FC, useEffect } from 'react';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';

const VISIBLE_MS = 10000;

// Says a video was removed and offers to bring it back. It is fixed to the
// screen, because the person is usually far down the board by then and the
// paste field is out of sight. It sits above the selection bar when that is
// showing.
export const RemovedBar: FC<{
  lifted: boolean;
  onUndo: () => void;
  onDismiss: () => void;
}> = ({ lifted, onUndo, onDismiss }) => {
  const t = useT();

  useEffect(() => {
    const timer = setTimeout(onDismiss, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  return (
    <div
      className={clsx(
        'fixed inset-x-0 z-[140] flex justify-center ps-[276px] pe-[12px] pointer-events-none mobile:ps-[12px]',
        lifted
          ? 'bottom-[88px] mobile:bottom-[calc(204px+env(safe-area-inset-bottom))]'
          : 'bottom-[24px] mobile:bottom-[calc(140px+env(safe-area-inset-bottom))]'
      )}
    >
      <div
        role="status"
        className="pointer-events-auto max-w-full flex items-center gap-[8px] h-[48px] ps-[20px] pe-[8px] rounded-full bg-post0-ink text-white shadow-[0_8px_24px_rgba(36,43,46,0.28)]"
      >
        <span className="text-[14px] whitespace-nowrap">
          {t('inspiration_removed', 'Removed.')}
        </span>
        <button
          type="button"
          onClick={onUndo}
          className="h-[36px] px-[14px] rounded-full bg-white text-[14px] font-[600] text-post0-ink outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-post0-ink"
        >
          {t('inspiration_undo', 'Undo')}
        </button>
      </div>
    </div>
  );
};
