import { useState } from 'react';
import type { CustomerInfo, Package } from '@revenuecat/purchases-js';
import { AppleIcon } from '../design/apple-icon';
import dayjs from 'dayjs';
import { SettingsHeader, pillPrimaryClassName } from '../design/primitives';
import { post0ProFeatures } from './post0.pricing';

const cycles = new Map([
  ['post0_pro_monthly', 'Monthly'],
  ['post0_pro_monthly_1499', 'Monthly'],
  ['post0_pro_monthly_web', 'Monthly'],
  ['post0_pro_yearly', 'Yearly'],
  ['post0_pro_yearly_9999', 'Yearly'],
  ['post0_pro_yearly_web', 'Yearly'],
  ['post0_pro_weekly', 'Weekly'],
]);

export function subscriptionDetails(
  source: 'apple' | 'stripe',
  info?: CustomerInfo
) {
  const apple = source === 'apple';
  const active = info?.entitlements.active.pro;
  const complimentary = active?.store === 'promotional';
  const pro =
    active &&
    (complimentary ||
      (apple
        ? active.store === 'app_store'
        : ['stripe', 'rc_billing'].includes(active.store)))
      ? active
      : undefined;
  const sub =
    pro && info?.subscriptionsByProductIdentifier[pro.productIdentifier];
  const match = sub?.isActive && sub.store === pro?.store ? sub : undefined;
  const trial = pro?.periodType === 'trial';
  const portal = match?.managementURL || (pro && info?.managementURL);
  return {
    apple,
    complimentary,
    trial,
    cycle:
      pro && !complimentary ? cycles.get(pro.productIdentifier) : undefined,
    price: !trial && !complimentary ? match?.price?.formattedPrice : undefined,
    date: pro?.expirationDate,
    ending: !!pro?.expirationDate && !pro.willRenew,
    url: complimentary
      ? null
      : apple
      ? 'https://apps.apple.com/account/subscriptions'
      : portal?.startsWith('https://')
      ? portal
      : null,
  };
}

export function PlanSummary({
  details,
  openPortal,
  monthly,
  yearly,
}: {
  details: ReturnType<typeof subscriptionDetails>;
  openPortal?: () => Promise<void>;
  monthly?: Package;
  yearly?: Package;
}) {
  const { apple, complimentary, trial, cycle, price, date, ending, url } =
    details;
  const [portalState, setPortalState] = useState<'idle' | 'opening' | 'failed'>(
    'idle'
  );
  const canOpen = openPortal && portalState !== 'failed';
  const provider = apple ? 'App Store' : 'Stripe';
  const status = complimentary
    ? 'Complimentary'
    : ending
    ? 'Ending'
    : trial
    ? 'Trial'
    : 'Active';
  const hint = complimentary
    ? 'No recurring payment.'
    : apple
    ? 'Manage or cancel with the Apple Account used to subscribe.'
    : url || canOpen
    ? 'Update payment details, view invoices or cancel your subscription.'
    : 'Billing details are unavailable. Contact support to manage or cancel your subscription.';
  return (
    <div className="flex flex-col gap-5 text-post0-ink">
      <SettingsHeader
        title="Billing & plans"
        description="Manage your workspace subscription."
      />
      <section className="rounded-2xl border border-post0-line bg-white p-5 sm:p-7">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xl font-semibold tracking-tight">Post0 Pro</h3>
          <span className="rounded-full bg-post0-fill px-3 py-1 text-xs font-medium">
            {status}
          </span>
        </div>
        <dl className="[&_dt]:text-sm [&_dt]:text-post0-muted [&_dd]:mt-1 [&_dd]:font-medium my-6 grid grid-cols-2 gap-5 sm:grid-cols-4">
          {!complimentary && (
            <>
              <div>
                <dt>Billing cycle</dt>
                <dd>{cycle || 'Check with ' + provider}</dd>
              </div>
              <div>
                <dt>Billed by</dt>
                <dd>{provider}</dd>
              </div>
            </>
          )}
          {price && (
            <div>
              <dt>Last payment</dt>
              <dd>{price}</dd>
            </div>
          )}
          {date && (
            <div>
              <dt>
                {ending ? 'Access until' : trial ? 'Trial ends' : 'Renews'}
              </dt>
              <dd>{dayjs(date).format('MMM D, YYYY')}</dd>
            </div>
          )}
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-post0-line pt-5">
          <p className="max-w-[370px] text-sm text-post0-muted">{hint}</p>
          {!complimentary &&
            (!url && canOpen ? (
              <button
                type="button"
                className={
                  pillPrimaryClassName +
                  ' inline-flex min-h-[44px] px-5 text-sm'
                }
                disabled={portalState === 'opening'}
                onClick={async () => {
                  setPortalState('opening');
                  try {
                    await openPortal();
                    setPortalState('idle');
                  } catch {
                    setPortalState('failed');
                  }
                }}
              >
                {portalState === 'opening' ? 'Opening…' : 'Manage subscription'}
              </button>
            ) : (
              <a
                href={url || 'mailto:hello@post0.ai'}
                target="_blank"
                rel="noopener noreferrer"
                className={
                  pillPrimaryClassName +
                  ' inline-flex min-h-[44px] gap-1.5 px-5 text-sm'
                }
              >
                {apple && <AppleIcon />}
                {url ? 'Manage subscription' : 'Contact support'}
              </a>
            ))}
        </div>
      </section>
      {monthly && yearly && (
        <details className="rounded-2xl border border-post0-line bg-white p-5 text-sm">
          <summary className="cursor-pointer font-medium">
            Compare plans
          </summary>
          <p className="my-3 text-post0-muted">
            Web prices. App Store prices may vary.
          </p>
          <div className="flex justify-between py-2">
            <span>Free · 5 videos a month</span>
            <span>$0</span>
          </div>
          {[monthly, yearly].map((pkg) => {
            const period = pkg === monthly ? 'Monthly' : 'Yearly';
            return (
              <div
                key={period}
                className="flex justify-between gap-2 border-t border-post0-line py-3"
              >
                <span>
                  Pro · {period}
                  {cycle === period && ' · Your billing cycle'}
                </span>
                <span>{pkg.webBillingProduct.price.formattedPrice}</span>
              </div>
            );
          })}
        </details>
      )}
      <details className="rounded-2xl border border-post0-line bg-white p-5 text-sm">
        <summary className="cursor-pointer font-medium">
          What’s included in Pro?
        </summary>
        <ul className="mt-3 space-y-1 text-post0-muted">
          {post0ProFeatures.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
