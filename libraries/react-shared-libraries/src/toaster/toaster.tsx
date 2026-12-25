'use client';

import { useCallback, useEffect, useState } from 'react';
import EventEmitter from 'events';
import { CircleCheck, TriangleAlert, X } from 'lucide-react';

type Notice = { text: string; type?: 'success' | 'warning' };
const toaster = new EventEmitter();

export const Toaster = () => {
  const [notice, setNotice] = useState<Notice>();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const warning = notice?.type === 'warning';

  useEffect(() => {
    const receive = (next: Notice) => setNotice(next);
    toaster.on('show', receive);
    return () => { toaster.off('show', receive); };
  }, []);

  useEffect(() => {
    if (!notice || hovered || focused) return;
    const timer = setTimeout(() => setNotice(undefined), warning ? 6000 : 3200);
    return () => clearTimeout(timer);
  }, [notice, hovered, focused, warning]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(28px+env(safe-area-inset-bottom))] mobile:bottom-auto mobile:top-[calc(68px+env(safe-area-inset-top))] z-[900] flex justify-center px-4">
      <div role={warning ? 'alert' : 'status'} aria-atomic="true">
        {notice && (
          <div
            className="pointer-events-auto flex items-center gap-3 min-w-[min(290px,88vw)] max-w-[min(460px,90vw)] rounded-[15px] border border-[#e2e2db] bg-white py-3 pl-4 pr-3 text-[14px] leading-5 text-[#222827] shadow-[0_5px_22px_#20251e14,0_1px_3px_#20251e0a]"
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
          >
            {warning ? (
              <TriangleAlert aria-hidden size={20} className="shrink-0 text-amber-700" />
            ) : (
              <CircleCheck aria-hidden size={20} className="shrink-0 text-emerald-600" />
            )}
            <span className="min-w-0 [overflow-wrap:anywhere]">{notice.text}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              className="ml-auto shrink-0 rounded-full p-1 text-[#696e69] hover:bg-[#f3f3f0]"
              onClick={() => {
                setNotice(undefined);
                setFocused(false);
                setHovered(false);
              }}
            >
              <X size={16} aria-hidden />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export const useToaster = () => ({
  show: useCallback((text: string, type?: Notice['type']) => {
    toaster.emit('show', { text, type });
  }, []),
});
