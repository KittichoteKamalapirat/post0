'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { CreditCard, ChevronRight } from 'lucide-react';
import { useVariables } from '@post0/react/helpers/variable.context';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useUser } from '../layout/user.context';
import { usePost0Usage } from './use-post0-usage';

export function useBillingShortcutVisible() {
  const user = useUser();
  const { post0RevenueCatKey } = useVariables();
  return !!post0RevenueCatKey && !!user?.orgId && !user.post0Guest;
}

function UsageRing({ used, limit }: { used: number; limit: number }) {
  const t = useT();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const pinned = useRef(false);
  const close = () => {
    pinned.current = false;
    setOpen(false);
  };
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div ref={root} className="relative shrink-0"
      onPointerEnter={e => { if (e.pointerType === 'mouse') setOpen(true); }}
      onPointerLeave={() => { if (!pinned.current && !root.current?.querySelector(':focus-visible')) close(); }}>
      <button type="button" aria-expanded={open} aria-describedby={open ? id : undefined}
        aria-label={t('post0_video_usage', '{{used}} of {{limit}} videos used', { used, limit })}
        onFocus={() => setOpen(true)} onBlur={close}
        onClick={() => {
          pinned.current = !pinned.current;
          setOpen(pinned.current);
        }}
        className="grid place-items-center w-[40px] h-[40px] mobile:w-[44px] rounded-[10px] focus-visible:ring-2 focus-visible:ring-post0-ink">
        <svg width="21" height="21" viewBox="0 0 24 24" className="-rotate-90" fill="none" strokeWidth="3.5" aria-hidden>
          <circle cx="12" cy="12" r="9" stroke="var(--post0-line)" />
          <circle cx="12" cy="12" r="9" pathLength="100"
            stroke={used >= limit ? '#b45309' : 'currentColor'}
            strokeDasharray={Math.min(100, Math.max(0, used / limit * 100)) + ' 100'} />
        </svg>
      </button>
      {open && (
        <div id={id} role="tooltip" className="absolute bottom-full end-0 z-[30] pb-[5px] w-max max-w-[210px]">
          <div className="rounded-[10px] bg-post0-ink text-white px-[12px] py-[8px] text-[13px] shadow-md">
            <strong>{t('quota_count_used', '{{used}}/{{limit}} used', { used, limit })}</strong>
            <div className="text-[12px]">{t('monthly_videos', 'Videos this month')}</div>
          </div>
        </div>
      )}
    </div>
  );
}

export function BillingShortcut({ onClick }: { onClick?: () => void }) {
  const user = useUser();
  const t = useT();
  const free = user?.workspacePlan === 'free';
  const pro = user?.workspacePlan === 'apple' || user?.workspacePlan === 'stripe';
  const visible = useBillingShortcutVisible();
  const { data } = usePost0Usage(visible && free);
  if (!visible) return null;
  return (
    <div className="flex items-center rounded-[10px] hover:bg-post0-fill focus-within:bg-post0-fill">
      <Link href="/settings?tab=plan" onClick={onClick}
        aria-label={t('billing_and_plans', 'Billing & plans')}
        className="flex flex-1 min-w-0 items-center h-[40px] gap-[10px] px-[10px] rounded-[10px] text-[14px] font-[500] focus-visible:ring-2 focus-visible:ring-post0-ink">
        <CreditCard size={17} aria-hidden className="shrink-0" />
        <span className="truncate">{t('billing', 'Billing')}</span>
        {(free || pro) && (
          <span className={'text-[11px] px-[7px] py-[2px] font-[600] rounded-[7px] ' +
            (free ? 'bg-post0-fill-strong text-post0-ink' : 'bg-emerald-100 text-emerald-800')}>
            {free ? t('free_badge', 'Free') : 'Pro'}
          </span>
        )}
        {pro && <ChevronRight size={15} className="ms-auto" aria-hidden />}
      </Link>
      {free && data && data.limit > 0 && (
        <UsageRing key={data.orgId} used={data.used} limit={data.limit} />
      )}
    </div>
  );
}
