'use client';

import React, { FC, useCallback, useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import clsx from 'clsx';
import dayjs from 'dayjs';
import { canPurchase } from './purchase-access';
import type {
  Package,
  Period,
  Price,
  Purchases as PurchasesInstance,
} from '@revenuecat/purchases-js';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useVariables } from '@post0/react/helpers/variable.context';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { useToaster } from '@post0/react/toaster/toaster';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  pillOutlineClassName,
  SettingsEmpty,
  SettingsHeader,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import {
  Post0BillingPeriod,
  Post0PricingCards,
  post0ProButtonClassName,
} from '@post0/frontend/components/billing/post0.pricing';

// The backend answers a save past the free quota with this exact message.
export const POST0_PRO_REQUIRED = 'Post0 Pro is required.';
const PRO_ENTITLEMENT = 'pro';

const customerID = (orgId: string) => 'workspace:' + orgId;
type WorkspacePlan = 'stripe' | 'apple' | 'free';

const useVerifiedPlan = () => {
  const user = useUser();
  const fetch = useFetch();
  return useCallback(async (): Promise<WorkspacePlan> => {
    const response = await fetch('/user/self', { cache: 'no-store' });
    if (!response.ok) throw new Error('Workspace verification failed.');
    const identity = await response.json();
    if (!user?.orgId || identity.id !== user.id || identity.orgId !== user.orgId ||
        !['stripe', 'apple', 'free'].includes(identity.workspacePlan)) {
      throw new Error('Workspace verification failed.');
    }
    return identity.workspacePlan;
  }, [fetch, user?.orgId, user?.id]);
};

const post0Purchases = async (
  apiKey: string,
  appUserId: string
): Promise<PurchasesInstance> => {
  const { Purchases } = await import('@revenuecat/purchases-js');
  if (!Purchases.isConfigured()) {
    return Purchases.configure({ apiKey, appUserId });
  }
  const purchases = Purchases.getSharedInstance();
  if (purchases.getAppUserId() !== appUserId) {
    await purchases.changeUser(appUserId);
  }
  return purchases;
};

type Post0Plan = {
  pro: boolean;
  source: WorkspacePlan;
  renewsAt: Date | null;
  willRenew: boolean;
  managementURL: string | null;
  packages: Package[];
};

const usePost0Plan = () => {
  const { post0RevenueCatKey } = useVariables();
  const user = useUser();
  const verify = useVerifiedPlan();
  const load = useCallback(async (): Promise<Post0Plan> => {
    const source = await verify();
    const id = customerID(user!.orgId);
    const purchases = await post0Purchases(post0RevenueCatKey!, id);
    const [offerings, customerInfo] = await Promise.all([
      purchases.getOfferings(),
      purchases.getCustomerInfo(),
    ]);
    if (purchases.getAppUserId() !== id) throw new Error('Workspace changed.');
    const entitlement = customerInfo.entitlements.active[PRO_ENTITLEMENT];
    return {
      source,
      pro: source !== 'free',
      renewsAt: entitlement?.expirationDate || null,
      willRenew: !!entitlement?.willRenew,
      managementURL: source === 'stripe' && user?.role === 'SUPERADMIN'
        ? customerInfo.managementURL : null,
      packages: offerings.current?.availablePackages || [],
    };
  }, [post0RevenueCatKey, user?.orgId, user?.role, verify]);
  return useSWR(
    post0RevenueCatKey && user?.orgId && !user.post0Guest
      ? ['post0-plan', user.orgId, user.id, user.role] : null,
    load,
    { revalidateOnFocus: true }
  );
};

const usePost0Usage = () => {
  const user = useUser();
  const fetch = useFetch();
  const load = useCallback(async () => {
    const response = await fetch('/post0/video-batches/usage');
    if (!response.ok) throw new Error('Usage unavailable.');
    const usage: { orgId: string; used: number; limit: number; resetsAt: string } = await response.json();
    if (usage.orgId !== user?.orgId) throw new Error('Workspace changed.');
    return usage;
  }, [fetch, user?.orgId]);
  return useSWR(user?.orgId ? ['post0-usage', user.orgId] : null, load);
};

const trialDays = (period: Period | undefined) =>
  !period
    ? 0
    : period.number *
      ({ day: 1, week: 7, month: 30, year: 365 } as const)[period.unit];

// "$8.33", in the price's own currency.
const formatMicros = (price: Price, micros: number) => {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: price.currency,
    }).format(micros / 1_000_000);
  } catch {
    return price.formattedPrice;
  }
};

// The offering's monthly and yearly packages, by their billing period.
const packageFor = (packages: Package[], period: Post0BillingPeriod) =>
  packages.find(
    (rcPackage) =>
      rcPackage.webBillingProduct.period?.unit ===
      (period === 'yearly' ? 'year' : 'month')
  );

// How far into the free videos of the month the user is.
const UsageMeter: FC<{ used: number; limit: number; resetsAt: string }> = ({ used, limit, resetsAt }) => {
  const t = useT();
  const full = used >= limit;
  return (
    <div className="flex flex-col gap-[10px] p-[18px] rounded-[12px] border border-post0-line bg-white">
      <div className="flex items-center justify-between gap-[12px] text-[14px]">
        <span className="font-[600] text-post0-ink">
          {t('post0_free_videos_this_month', 'Free videos this month')}
        </span>
        <span className="tabular-nums text-post0-muted">
          {t('post0_used_of_limit', '{{used}} of {{limit}} used', {
            used,
            limit,
          })}
        </span>
      </div>
      <div className="h-[6px] rounded-full bg-post0-fill overflow-hidden">
        <div
          className={clsx(
            'h-full rounded-full',
            full ? 'bg-post0-accent' : 'bg-post0-ink'
          )}
          style={{
            width: `${limit > 0 ? Math.min(100, (used / limit) * 100) : 100}%`,
          }}
        />
      </div>
      <p className="text-[13px] text-post0-muted">
        {t('post0_usage_reset', 'Resets {{date}}', {
          date: new Date(resetsAt).toLocaleString(undefined, {
            month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
          }),
        })}
      </p>
      {full && (
        <p className="text-[13px] text-post0-muted">
          {t(
            'post0_free_limit_reached',
            'You’ve used this month’s video allowance. Upgrade or schedule for another month.'
          )}
        </p>
      )}
    </div>
  );
};

export const Post0Paywall: FC = () => {
  const user = useUser();
  const t = useT();
  if (!user?.id || user.post0Guest !== false) {
    return (
      <SettingsEmpty>
        <a href="/auth/login" className={post0ProButtonClassName}>
          {t('post0_sign_in_to_upgrade', 'Sign in to upgrade')}
        </a>
      </SettingsEmpty>
    );
  }
  if (user.role !== 'SUPERADMIN') {
    const hasPro = user.workspacePlan === 'stripe' || user.workspacePlan === 'apple';
    return (
      <SettingsEmpty>
        {hasPro
          ? t('post0_workspace_pro', 'This workspace has Post0 Pro.')
          : t('post0_owner_upgrade', 'Ask your workspace owner to upgrade to Post0 Pro.')}
      </SettingsEmpty>
    );
  }
  return <SignedInPaywall key={user.id + user.orgId} />;
};

const SignedInPaywall: FC = () => {
  const fetch = useFetch();
  const t = useT();
  const toaster = useToaster();
  const user = useUser();
  const { post0RevenueCatKey } = useVariables();
  const { data: plan, error, mutate } = usePost0Plan();
  const { data: usage } = usePost0Usage();
  const verify = useVerifiedPlan();
  const { mutate: refresh } = useSWRConfig();
  const [buying, setBuying] = useState('');

  const buy = useCallback(
    async (rcPackage: Package) => {
      if (buying || !canPurchase(user) || plan?.pro) return;
      setBuying(rcPackage.identifier);
      const { ErrorCode, PurchasesError } = await import(
        '@revenuecat/purchases-js'
      );
      let submitted = false;
      try {
        // A sign-out or account switch in another tab can leave a stale paywall.
        const response = await fetch('/user/self', { cache: 'no-store' });
        const current = response.ok ? await response.json() : null;
        if (!current || current.post0Guest !== false || current.id !== user.id) {
          window.location.assign('/auth/login');
          return;
        }
        if (current.role !== 'SUPERADMIN') {
          window.location.reload();
          return;
        }
        if (current.orgId !== user.orgId || current.workspacePlan !== 'free') {
          await mutate();
          return;
        }
        const id = customerID(user.orgId);
        const purchases = await post0Purchases(post0RevenueCatKey!, id);
        const info = await purchases.getCustomerInfo();
        if (info.entitlements.active[PRO_ENTITLEMENT]) {
          await mutate();
          return;
        }
        if (purchases.getAppUserId() !== id)
          throw new Error('Account changed');
        await purchases.purchase({
          rcPackage,
          customerEmail: user.email || undefined,
        });
        submitted = true;
        const updated = await mutate();
        await refresh('/user/self');
        if (!updated?.pro || await verify() === 'free') {
          toaster.show(t('post0_purchase_pending', 'We’re confirming your purchase. Check your plan again shortly.'), 'warning');
          return;
        }
        toaster.show(
          t('post0_pro_active', 'Post0 Pro is active. Save your post again.'),
          'success'
        );
      } catch (e) {
        if (
          !(e instanceof PurchasesError) ||
          e.errorCode !== ErrorCode.UserCancelledError
        ) {
          toaster.show(
            submitted
              ? t('post0_purchase_pending', 'We’re confirming your purchase. Check your plan again shortly.')
              : t('post0_purchase_failed', 'The purchase did not go through.'),
            'warning'
          );
        }
      } finally {
        setBuying('');
      }
    },
    [post0RevenueCatKey, user, mutate, toaster, t, buying, fetch, plan?.pro, verify, refresh]
  );

  if (error) {
    return (
      <SettingsEmpty>
        {t(
          'post0_plan_unavailable',
          'Plans could not be loaded. Try again later.'
        )}
      </SettingsEmpty>
    );
  }

  const monthly = plan && packageFor(plan.packages, 'monthly');
  const yearly = plan && packageFor(plan.packages, 'yearly');

  if (plan?.pro && (!monthly || !yearly)) {
    return <SettingsHeader title="Post0 Pro" description={t('post0_workspace_pro', 'This workspace has Post0 Pro.')} />;
  }
  if (!plan || !monthly || !yearly) {
    return plan ? (
      <SettingsEmpty>
        {t(
          'post0_plan_unavailable',
          'Plans could not be loaded. Try again later.'
        )}
      </SettingsEmpty>
    ) : (
      <div className="grid gap-[16px] sm:grid-cols-2">
        <Skeleton className="h-[380px] rounded-[16px]" />
        <Skeleton className="h-[380px] rounded-[16px]" />
      </div>
    );
  }

  const monthlyPrice = monthly.webBillingProduct.price;
  const yearlyPrice = yearly.webBillingProduct.price;
  const days = trialDays(
    monthly.webBillingProduct.freeTrialPhase?.period ||
      yearly.webBillingProduct.freeTrialPhase?.period
  );
  // Prices and dates go into the text as they are, not HTML-escaped.
  const raw = { interpolation: { escapeValue: false } };
  const packages = { monthly, yearly };

  return (
    <div className="flex flex-col gap-[20px]">
      <SettingsHeader
        title={t('plan', 'Plan')}
        description={
          plan.pro
            ? plan.renewsAt
              ? t(
                  plan.willRenew ? 'post0_pro_renews' : 'post0_pro_ends',
                  plan.willRenew
                    ? 'You are on Post0 Pro. It renews on {{date}}.'
                    : 'You are on Post0 Pro until {{date}}.',
                  { date: dayjs(plan.renewsAt).format('MMMM D, YYYY'), ...raw }
                )
              : t('post0_on_pro', 'You are on Post0 Pro.')
            : t(
                'post0_on_free',
                'You are on the free plan. Upgrade for unlimited videos.'
              )
        }
        action={
          plan.pro && !!plan.managementURL ? (
            <a
              href={plan.managementURL}
              target="_blank"
              rel="noopener noreferrer"
              className={clsx(
                pillOutlineClassName,
                'inline-flex h-[36px] px-[16px] text-[14px]'
              )}
            >
              {t('manage_subscription', 'Manage subscription')}
            </a>
          ) : undefined
        }
      />
      {plan.pro && (
        <p className="text-sm text-post0-muted">
          {plan.source === 'apple'
            ? 'This workspace has Pro through the App Store. The purchaser can manage it in Apple subscriptions.'
            : 'This workspace has Pro through web billing.'}
        </p>
      )}
      {!plan.pro && !!usage && <UsageMeter {...usage} />}
      <Post0PricingCards
        prices={{
          monthly: {
            price: monthlyPrice.formattedPrice,
            amount: monthlyPrice.amountMicros,
            period: t('month', 'month'),
            note: t('post0_billed_monthly', 'Billed monthly, cancel anytime'),
          },
          yearly: {
            price: yearlyPrice.formattedPrice,
            amount: yearlyPrice.amountMicros,
            period: t('year', 'year'),
            note: t('post0_yearly_per_month', 'About {{price}} a month', {
              price: formatMicros(yearlyPrice, yearlyPrice.amountMicros / 12),
              ...raw,
            }),
          },
        }}
        proBadge={
          days
            ? t('post0_trial_badge', '{{days}}-day free trial', { days })
            : undefined
        }
        current={plan.pro ? 'pro' : 'free'}
        freeAction={
          !plan.pro && (
            <button
              type="button"
              disabled={true}
              className={clsx(
                pillOutlineClassName,
                'flex w-full h-[44px] px-[18px] text-[14px]'
              )}
            >
              {t('your_plan', 'Your plan')}
            </button>
          )
        }
        proAction={
          plan.pro
            ? undefined
            : (period) => (
                <button
                  type="button"
                  disabled={!!buying}
                  onClick={() => buy(packages[period])}
                  className={clsx(
                    post0ProButtonClassName,
                    'flex w-full h-[44px] px-[18px] text-[14px]'
                  )}
                >
                  {days
                    ? t(
                        'post0_start_trial_button',
                        'Start {{days}}-day free trial',
                        {
                          days,
                        }
                      )
                    : t('post0_upgrade_button', 'Upgrade to Pro')}
                </button>
              )
        }
        footnote={
          plan.pro
            ? undefined
            : (period) => {
                const price =
                  packages[period].webBillingProduct.price.formattedPrice;
                const per =
                  period === 'yearly' ? t('year', 'year') : t('month', 'month');
                return days
                  ? t(
                      'post0_trial_terms',
                      'Free for {{days}} days, then {{price}}/{{per}}. Cancel anytime before the trial ends and you pay nothing.',
                      { days, price, per, ...raw }
                    )
                  : t('post0_terms', '{{price}}/{{per}}. Cancel anytime.', {
                      price,
                      per,
                      ...raw,
                    });
              }
        }
      />
    </div>
  );
};

export const usePost0Paywall = () => {
  const { post0RevenueCatKey } = useVariables();
  const { openModal } = useModals();
  const t = useT();
  const open = useCallback(() => {
    openModal({
      id: 'post0-paywall',
      title: t('post0_upgrade', 'Upgrade to Post0 Pro'),
      size: 760,
      children: <Post0Paywall />,
    });
  }, [openModal, t]);
  return post0RevenueCatKey ? open : undefined;
};
