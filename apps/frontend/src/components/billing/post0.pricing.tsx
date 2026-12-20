'use client';

import React, { FC, ReactNode, useEffect, useState } from 'react';
import clsx from 'clsx';
import Link from 'next/link';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
import {
  POST0_FREE,
  POST0_LIMITS,
  POST0_SITE,
} from '@post0/frontend/components/post0-site/post0-site.config';
import { useUtmUrl } from '@post0/helpers/utils/utm.saver';
import { capturePostHogEvent } from '@post0/frontend/components/layout/posthog.component';

// The Free and Pro cards of the pricing page, the home page and Settings >
// Plan. Prices and buttons come from the caller: the site reads the US list
// prices, the app reads RevenueCat and buys.

export type Post0BillingPeriod = 'monthly' | 'yearly';

export type Post0PeriodPrice = {
  // "$14.99"
  price: string;
  // "month"
  period: string;
  // The price as a number in any unit, to work out the yearly saving.
  amount: number;
  // One muted line under the price.
  note?: string;
};

export const post0FreeFeatures = [
  `${POST0_FREE.videosPerMonth} videos a month`,
  'Unlimited channels',
  `Up to ${POST0_LIMITS.destinationsPerBatch} destinations per video`,
  'Post now or schedule',
  'Post from ChatGPT, Claude and other AI assistants',
];

export const post0ProFeatures = [
  'Unlimited videos',
  'Unlimited channels',
  `Up to ${POST0_LIMITS.destinationsPerBatch} destinations per video`,
  'Post now or schedule',
  'Post from ChatGPT, Claude and other AI assistants',
];

// The Pro card's button, the one black pill of the cards. The caller adds
// display and size.
export const post0ProButtonClassName = pillPrimaryClassName;

// The site's buttons inside the cards. Server pages render these, since a
// class name exported from this client file can't be read on the server.
export const Post0PricingLink: FC<{
  href: string;
  pro?: boolean;
  children: ReactNode;
}> = ({ href, pro, children }) => {
  const className = clsx(
    pro ? post0ProButtonClassName : pillOutlineClassName,
    'inline-flex h-[46px] w-full px-6 text-sm'
  );
  const storeHref = useAppStoreCampaignHref(href);
  // Pages of the site go through Link; mail and App Store links don't.
  return href.startsWith('/') ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <a
      href={storeHref}
      className={className}
      onClick={
        storeHref === href
          ? undefined
          : () => trackAppStoreClick('pricing_pro', storeHref)
      }
    >
      {children}
    </a>
  );
};

// The App Store link with a campaign naming where the visitor came from:
// the ref or utm_source UtmSaver kept, else the host of the first referrer
// ("web_fazier", "web_alternativeto_net", "web_direct"). Other links pass
// through unchanged.
export const useAppStoreCampaignHref = (href: string) => {
  const utm = useUtmUrl();
  const [referrer, setReferrer] = useState('');
  useEffect(() => {
    setReferrer(localStorage.getItem('referrer') || '');
  }, []);
  const appId = href.match(/apps\.apple\.com\/.*\/id(\d+)/)?.[1];
  if (!appId) return href;
  let source = utm;
  if (!source && referrer) {
    try {
      const host = new URL(referrer).hostname.replace(/^www\./, '');
      if (host !== new URL(POST0_SITE.url).hostname.replace(/^www\./, '')) {
        source = host;
      }
    } catch {
      source = '';
    }
  }
  const campaign = `web_${
    source
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'direct'
  }`.slice(0, 40);
  return `https://apps.apple.com/app/apple-store/id${appId}?pt=${POST0_SITE.appStoreProviderToken}&ct=${campaign}&mt=8`;
};

// One PostHog event per App Store button, so clicks per button can be set
// against the downloads App Store Connect counts per campaign (ct).
export const trackAppStoreClick = (placement: string, storeHref: string) =>
  capturePostHogEvent('app_store_clicked', {
    placement,
    campaign: new URL(storeHref).searchParams.get('ct'),
  });

const CheckGlyph: FC = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
    className="mt-[3px] shrink-0"
  >
    <path
      d="M3.5 8.5 6.5 11.5 12.5 4.5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const CurrentBadge: FC = () => (
  <span className="h-[22px] px-[10px] rounded-full bg-post0-fill text-post0-muted text-[12px] leading-[22px] font-[600] whitespace-nowrap">
    Current plan
  </span>
);

export const Post0PricingCards: FC<{
  prices: Record<Post0BillingPeriod, Post0PeriodPrice>;
  // A pill next to "Post0 Pro", like "7-day free trial".
  proBadge?: string;
  current?: 'free' | 'pro';
  freeAction?: ReactNode;
  // A function when the button depends on the period. Server pages pass a
  // node, since functions can't cross into a client component.
  proAction?: ReactNode | ((period: Post0BillingPeriod) => ReactNode);
  // A small line under the cards, like the trial terms.
  footnote?: ReactNode | ((period: Post0BillingPeriod) => ReactNode);
}> = ({ prices, proBadge, current, freeAction, proAction, footnote }) => {
  const [period, setPeriod] = useState<Post0BillingPeriod>('yearly');
  const selected = prices[period];
  // How much less a year costs than twelve months, rounded down, shown on the
  // Yearly tab as "Save 44%".
  const yearlySaving =
    prices.monthly.amount > 0
      ? Math.floor(
          (1 - prices.yearly.amount / (prices.monthly.amount * 12)) * 100
        )
      : 0;

  return (
    <div className="flex flex-col gap-[20px]">
      <div
        role="radiogroup"
        aria-label="Billing period"
        className="self-center inline-flex p-[4px] rounded-full bg-post0-fill"
      >
        {(['monthly', 'yearly'] as const).map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={period === option}
            onClick={() => setPeriod(option)}
            className={clsx(
              'h-[36px] px-[16px] rounded-full inline-flex items-center gap-[8px] text-[14px] font-[600] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-post0-ink',
              period === option
                ? 'bg-white text-post0-ink shadow-sm'
                : 'text-post0-muted hover:text-post0-ink'
            )}
          >
            {option === 'monthly' ? 'Monthly' : 'Yearly'}
            {option === 'yearly' && !!yearlySaving && (
              <span className="text-[12px] text-post0-green-ink">
                Save {yearlySaving}%
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="grid gap-[16px] sm:grid-cols-2">
        <article className="flex flex-col gap-[20px] p-[24px] sm:mt-[30px] rounded-[12px] border border-post0-line bg-white text-post0-ink">
          <div className="flex items-center justify-between gap-[8px]">
            <h3 className="text-[18px] font-[600]">Free</h3>
            {current === 'free' && <CurrentBadge />}
          </div>
          <div>
            <p className="text-[40px] leading-none font-[700] tracking-[-0.02em]">
              $0
            </p>
            <p className="mt-[8px] text-[14px] text-post0-muted">
              Free forever, no card needed
            </p>
          </div>
          <ul className="flex flex-col gap-[10px] text-[14px] leading-[1.45] text-post0-muted">
            {post0FreeFeatures.map((feature) => (
              <li key={feature} className="flex gap-[10px]">
                <CheckGlyph />
                {feature}
              </li>
            ))}
          </ul>
          {!!freeAction && <div className="mt-auto">{freeAction}</div>}
        </article>

        <article className="flex flex-col rounded-[12px] border-2 border-post0-ink bg-white text-post0-ink overflow-hidden">
          <div className="py-[6px] bg-post0-ink text-white text-center text-[12px] font-[600]">
            {current === 'pro' ? 'Current plan' : 'Recommended'}
          </div>
          <div className="flex-1 flex flex-col gap-[20px] p-[24px]">
            <div className="flex items-center justify-between gap-[8px]">
              <h3 className="text-[18px] font-[600]">Post0 Pro</h3>
              {current !== 'pro' && !!proBadge && (
                <span className="h-[22px] px-[10px] rounded-full bg-post0-fill text-post0-ink text-[12px] leading-[22px] font-[600] whitespace-nowrap">
                  {proBadge}
                </span>
              )}
            </div>
            <div>
              <p className="text-[40px] leading-none font-[700] tracking-[-0.02em]">
                {selected.price}
                <span className="text-[16px] font-[500] tracking-normal text-post0-muted">
                  /{selected.period}
                </span>
              </p>
              <p className="mt-[8px] text-[14px] text-post0-muted">
                {selected.note || '\u00a0'}
              </p>
            </div>
            <ul className="flex flex-col gap-[10px] text-[14px] leading-[1.45]">
              {post0ProFeatures.map((feature, index) => (
                <li
                  key={feature}
                  className={clsx('flex gap-[10px]', !index && 'font-[600]')}
                >
                  <CheckGlyph />
                  {feature}
                </li>
              ))}
            </ul>
            {!!proAction && (
              <div className="mt-auto">
                {typeof proAction === 'function'
                  ? proAction(period)
                  : proAction}
              </div>
            )}
          </div>
        </article>
      </div>

      {!!footnote && (
        <p className="text-center text-[13px] text-post0-muted">
          {typeof footnote === 'function' ? footnote(period) : footnote}
        </p>
      )}
    </div>
  );
};
