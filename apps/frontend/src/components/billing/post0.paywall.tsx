'use client';

import React, { FC, useCallback, useState } from 'react';
import useSWR from 'swr';
import clsx from 'clsx';
import type {
  Package,
  Period,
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
  pillPrimaryClassName,
  SettingsEmpty,
  SettingsHeader,
  Skeleton,
} from '@post0/frontend/components/design/primitives';

// The backend answers a save past the free quota with this exact message.
export const POST0_PRO_REQUIRED = 'Post0 Pro is required.';
const PRO_ENTITLEMENT = 'pro';

// RevenueCat's app user id is the Post0 user id, the same id the backend
// checks Pro against. The SDK loads on first use, so pages that never show
// the paywall don't download it.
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
  managementURL: string | null;
  packages: Package[];
};

const usePost0Plan = () => {
  const { post0RevenueCatKey } = useVariables();
  const user = useUser();
  const load = useCallback(async (): Promise<Post0Plan> => {
    const purchases = await post0Purchases(post0RevenueCatKey!, user!.id);
    const [offerings, customerInfo] = await Promise.all([
      purchases.getOfferings(),
      purchases.getCustomerInfo(),
    ]);
    return {
      pro: !!customerInfo.entitlements.active[PRO_ENTITLEMENT],
      managementURL: customerInfo.managementURL,
      packages: offerings.current?.availablePackages || [],
    };
  }, [post0RevenueCatKey, user?.id]);
  return useSWR(
    post0RevenueCatKey && user?.id ? ['post0-plan', user.id] : null,
    load,
    { revalidateOnFocus: false }
  );
};

const usePost0Usage = () => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    return (await fetch('/post0/video-batches/usage')).json() as Promise<{
      used: number;
      limit: number;
    }>;
  }, []);
  return useSWR('post0-usage', load);
};

const periodLabel = (period: Period | null) =>
  period?.unit === 'year' ? 'year' : 'month';

const trialDays = (period: Period | undefined) =>
  !period
    ? 0
    : period.number *
      ({ day: 1, week: 7, month: 30, year: 365 } as const)[period.unit];

const Card: FC<{
  title: string;
  price: string;
  current: boolean;
  features: string[];
  children?: React.ReactNode;
}> = ({ title, price, current, features, children }) => {
  const t = useT();
  return (
    <div
      className={clsx(
        'flex-1 min-w-0 flex flex-col gap-[14px] p-[20px] rounded-[12px] bg-white border',
        current ? 'border-post0-ink' : 'border-post0-line'
      )}
    >
      <div className="flex items-center gap-[8px]">
        <div className="text-[16px] font-[600] text-post0-ink">{title}</div>
        {current && (
          <span className="h-[20px] px-[8px] rounded-full bg-post0-fill text-[12px] leading-[20px] text-post0-muted">
            {t('current_plan', 'Current plan')}
          </span>
        )}
      </div>
      <div className="text-[14px] text-post0-muted">{price}</div>
      <ul className="flex flex-col gap-[6px] text-[14px] text-post0-ink">
        {features.map((feature) => (
          <li key={feature}>{feature}</li>
        ))}
      </ul>
      {children}
    </div>
  );
};

export const Post0Paywall: FC = () => {
  const t = useT();
  const toaster = useToaster();
  const user = useUser();
  const { post0RevenueCatKey } = useVariables();
  const { data: plan, error, mutate } = usePost0Plan();
  const { data: usage } = usePost0Usage();
  const [buying, setBuying] = useState('');

  const buy = useCallback(
    async (rcPackage: Package) => {
      setBuying(rcPackage.identifier);
      const { ErrorCode, PurchasesError } = await import(
        '@revenuecat/purchases-js'
      );
      try {
        await (
          await post0Purchases(post0RevenueCatKey!, user!.id)
        ).purchase({ rcPackage, customerEmail: user?.email || undefined });
        await mutate();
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
            t('post0_purchase_failed', 'The purchase did not go through.'),
            'warning'
          );
        }
      } finally {
        setBuying('');
      }
    },
    [post0RevenueCatKey, user, mutate, toaster, t]
  );

  if (error) {
    return (
      <SettingsEmpty>
        {t('post0_plan_unavailable', 'Plans could not be loaded. Try again later.')}
      </SettingsEmpty>
    );
  }

  if (!plan) {
    return (
      <div className="flex gap-[16px] mobile:flex-col">
        <Skeleton className="flex-1 h-[220px] rounded-[12px]" />
        <Skeleton className="flex-1 h-[220px] rounded-[12px]" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[20px]">
      <SettingsHeader
        title={t('plan', 'Plan')}
        description={
          usage
            ? t(
                'post0_free_videos_used',
                '{{used}} of {{limit}} free videos this month',
                usage
              )
            : undefined
        }
      />
      <div className="flex gap-[16px] mobile:flex-col">
        <Card
          title={t('free', 'Free')}
          price={t('post0_free_price', '$0')}
          current={!plan.pro}
          features={[
            t('post0_free_videos', '{{limit}} videos a month', {
              limit: usage?.limit ?? 5,
            }),
            t('unlimited_channels', 'Unlimited channels'),
          ]}
        />
        <Card
          title={t('post0_pro', 'Post0 Pro')}
          price={plan.packages
            .map(
              (rcPackage) =>
                `${rcPackage.webBillingProduct.price.formattedPrice}/${periodLabel(
                  rcPackage.webBillingProduct.period
                )}`
            )
            .join(' · ')}
          current={plan.pro}
          features={[
            t('unlimited_videos', 'Unlimited videos'),
            t('unlimited_channels', 'Unlimited channels'),
          ]}
        >
          <div className="mt-auto flex flex-col gap-[8px]">
            {plan.pro
              ? !!plan.managementURL && (
                  <a
                    href={plan.managementURL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={clsx(
                      pillOutlineClassName,
                      'flex h-[40px] px-[18px] text-[14px]'
                    )}
                  >
                    {t('manage_subscription', 'Manage subscription')}
                  </a>
                )
              : plan.packages.map((rcPackage) => {
                  const product = rcPackage.webBillingProduct;
                  const days = trialDays(product.freeTrialPhase?.period);
                  const price = `${product.price.formattedPrice}/${periodLabel(
                    product.period
                  )}`;
                  return (
                    <button
                      key={rcPackage.identifier}
                      type="button"
                      disabled={!!buying}
                      onClick={() => buy(rcPackage)}
                      className={clsx(
                        pillPrimaryClassName,
                        'flex h-[40px] px-[18px] text-[14px]'
                      )}
                    >
                      {days
                        ? t(
                            'post0_start_trial',
                            'Start {{days}}-day free trial, then {{price}}',
                            { days, price }
                          )
                        : t('post0_subscribe', 'Subscribe for {{price}}', {
                            price,
                          })}
                    </button>
                  );
                })}
          </div>
        </Card>
      </div>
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
      children: <Post0Paywall />,
    });
  }, [openModal, t]);
  return post0RevenueCatKey ? open : undefined;
};
