'use client';

import React, { FC, useCallback, useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import clsx from 'clsx';
import copy from 'copy-to-clipboard';
import { usePost0Referral, usePost0Usage } from './use-post0-usage';
import { BillingSkeleton } from './billing-skeleton';
import { PlanSummary, subscriptionDetails } from './plan-summary';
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
    if (
      !user?.orgId ||
      identity.id !== user.id ||
      identity.orgId !== user.orgId ||
      identity.role !== 'SUPERADMIN' ||
      identity.post0Guest !== false ||
      !['stripe', 'apple', 'free'].includes(identity.workspacePlan)
    ) {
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
  details?: ReturnType<typeof subscriptionDetails>;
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
    // RevenueCat's PostHog events then land on this user, not on the workspace customer.
    purchases.setAttributes({ $posthogUserId: user!.id }).catch(() => {});
    const [offerings, info] = await Promise.all([
      purchases.getOfferings().catch(() => null),
      source === 'free'
        ? undefined
        : purchases.getCustomerInfo().catch(() => undefined),
    ]);
    if (purchases.getAppUserId() !== id) throw new Error('Workspace changed.');
    return {
      pro: source !== 'free',
      details:
        source === 'free' ? undefined : subscriptionDetails(source, info),
      packages: offerings?.current?.availablePackages || [],
    };
  }, [post0RevenueCatKey, user?.orgId, user?.id, user?.role, verify]);
  return useSWR(
    post0RevenueCatKey && user?.orgId && !user.post0Guest
      ? ['post0-plan', user.orgId, user.id, user.role]
      : null,
    load,
    { revalidateOnFocus: true }
  );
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
const UsageMeter: FC<{ used: number; limit: number; resetsAt: string }> = ({
  used,
  limit,
  resetsAt,
}) => {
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
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            timeZoneName: 'short',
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

// The workspace's invite link and what it has earned so far.
const InviteCard: FC = () => {
  const t = useT();
  const toaster = useToaster();
  const { data } = usePost0Referral();
  if (!data?.code || !data.perFriend) return null;
  const link = `${window.location.origin}/auth?ref=${data.code}`;
  return (
    <div className="flex flex-col gap-[10px] p-[18px] rounded-[12px] border border-post0-line bg-white">
      <span className="text-[14px] font-[600] text-post0-ink">
        {t('post0_invite_title', 'Invite a friend, get more free videos')}
      </span>
      <p className="text-[13px] text-post0-muted">
        {t(
          'post0_invite_body',
          'When a friend signs up with your link and publishes their first post, you both get {{count}} more free videos every month, up to {{max}} extra.',
          { count: data.perFriend, max: data.max }
        )}
      </p>
      <div className="flex flex-wrap items-center gap-[10px]">
        <input
          readOnly
          value={link}
          aria-label={t('post0_invite_link', 'Your invite link')}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 h-[40px] px-[12px] rounded-[8px] border border-post0-line bg-post0-fill text-[13px] text-post0-ink"
        />
        <button
          type="button"
          className={pillOutlineClassName + ' min-h-[40px] px-[16px] text-[13px]'}
          onClick={() => {
            copy(link);
            toaster.show(t('link_copied_to_clipboard', 'Link copied to clipboard'));
          }}
        >
          {t('copy_link', 'Copy Link')}
        </button>
      </div>
      <p className="text-[13px] tabular-nums text-post0-muted">
        {t(
          'post0_invite_progress',
          '{{joined}} joined, {{posted}} posted. You earned {{bonus}} of {{max}} extra videos a month.',
          {
            joined: data.joined,
            posted: data.posted,
            bonus: data.bonus,
            max: data.max,
          }
        )}
      </p>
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
    const hasPro =
      user.workspacePlan === 'stripe' || user.workspacePlan === 'apple';
    return (
      <SettingsEmpty>
        {hasPro
          ? t('post0_workspace_pro', 'This workspace has Post0 Pro.')
          : t(
              'post0_owner_upgrade',
              'Ask your workspace owner to upgrade to Post0 Pro.'
            )}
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
        if (
          !current ||
          current.post0Guest !== false ||
          current.id !== user.id
        ) {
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
        if (purchases.getAppUserId() !== id) throw new Error('Account changed');
        await purchases.purchase({
          rcPackage,
          customerEmail: user.email || undefined,
        });
        submitted = true;
        const updated = await mutate();
        await refresh('/user/self');
        if (!updated?.pro || (await verify()) === 'free') {
          toaster.show(
            t(
              'post0_purchase_pending',
              'We’re confirming your purchase. Check your plan again shortly.'
            ),
            'warning'
          );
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
              ? t(
                  'post0_purchase_pending',
                  'We’re confirming your purchase. Check your plan again shortly.'
                )
              : t('post0_purchase_failed', 'The purchase did not go through.'),
            'warning'
          );
        }
      } finally {
        setBuying('');
      }
    },
    [
      post0RevenueCatKey,
      user,
      mutate,
      toaster,
      t,
      buying,
      fetch,
      plan?.pro,
      verify,
      refresh,
    ]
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

  if (plan?.details) {
    const openPortal = async () => {
      if ((await verify()) !== 'stripe') throw new Error('Workspace changed.');
      const response = await fetch('/billing/portal', { cache: 'no-store' });
      const portal = response.ok && (await response.json()).portal;
      if (typeof portal !== 'string' || !portal.startsWith('https://')) {
        throw new Error('Portal unavailable.');
      }
      window.location.assign(portal);
    };
    return (
      <PlanSummary
        details={plan.details}
        monthly={monthly}
        yearly={yearly}
        openPortal={openPortal}
      />
    );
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
      <BillingSkeleton free={user.workspacePlan === 'free'} />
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
        title={t('billing_and_plans', 'Billing & plans')}
        description={t(
          'post0_on_free',
          'You are on the free plan. Upgrade for unlimited videos.'
        )}
      />
      {!!usage && <UsageMeter {...usage} />}
      <InviteCard />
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
        current="free"
        freeAction={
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
        }
        proAction={(period) => (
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
              ? t('post0_start_trial_button', 'Start {{days}}-day free trial', {
                  days,
                })
              : t('post0_upgrade_button', 'Upgrade to Pro')}
          </button>
        )}
        footnote={(period) => {
          const price = packages[period].webBillingProduct.price.formattedPrice;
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
        }}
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
