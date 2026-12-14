'use client';

import Link from 'next/link';
import { ArrowUpRight, CreditCard } from 'lucide-react';
import { useVariables } from '@post0/react/helpers/variable.context';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useUser } from '../layout/user.context';
import { usePost0Usage } from './use-post0-usage';

export function useBillingShortcutVisible() {
  const user = useUser();
  const { post0RevenueCatKey } = useVariables();
  return !!post0RevenueCatKey && !!user?.orgId && !user.post0Guest;
}

export function BillingShortcut({ compact = false, onClick }: { compact?: boolean; onClick?: () => void }) {
  const user = useUser();
  const t = useT();
  const free = user?.workspacePlan === 'free';
  const pro = user?.workspacePlan === 'apple' || user?.workspacePlan === 'stripe';
  const visible = useBillingShortcutVisible();
  const { data } = usePost0Usage(visible && free && !compact);
  if (!visible) return null;
  return (
    <Link href="/settings?tab=plan" onClick={onClick}
      className={compact ? 'flex items-center gap-[10px] px-[10px] rounded-[10px] hover:bg-post0-fill' :
        'block p-[14px] rounded-[12px] bg-white border border-post0-line hover:border-post0-muted text-[14px] mb-[6px]'}>
      {!compact && (free || pro) && (
        <div className="mb-[10px]">
          <strong>{free ? t('post0_free_plan', 'Free plan') : 'Post0 Pro'}</strong>
          {free && data && data.limit > 0 && (
            <>
              <div className="my-[8px] h-[5px] bg-post0-fill overflow-hidden rounded-full">
                <div className="h-full rounded-full bg-post0-ink" style={{width: Math.min(100, data.used / data.limit * 100) + '%'}} />
              </div>
              <span className="text-post0-muted text-[13px]">{t('post0_video_usage', '{{used}} of {{limit}} videos used', { used: data.used, limit: data.limit })}</span>
            </>
          )}
        </div>
      )}
      <span className="flex items-center gap-[10px] font-[500] w-full">
        <CreditCard size={17} aria-hidden />{t('billing_and_plans', 'Billing & plans')}
        <ArrowUpRight className="ms-auto" size={15} aria-hidden />
      </span>
    </Link>
  );
}
