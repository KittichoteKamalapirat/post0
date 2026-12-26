'use client';

import { FC } from 'react';
import clsx from 'clsx';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';
import {
  trackAppStoreClick,
  useAppStoreCampaignHref,
} from '@post0/frontend/components/billing/post0.pricing';

// Apple's own "Download on the App Store" badge, linking to the App Store
// with a campaign (ct) for the site that sent the visitor. Apple's marketing
// guidelines: use the artwork unchanged, at least 40px tall, with clear space
// of a quarter of its height, and never as the largest thing in a layout.
// The caller passes the height. `placement` names the button in PostHog.
export const Post0AppStoreBadge: FC<{
  placement: string;
  height: number;
  className?: string;
}> = ({ placement, height, className }) => {
  const href = useAppStoreCampaignHref(POST0_SITE.appStoreUrl ?? '');
  if (!POST0_SITE.appStoreUrl) return null;
  return (
    <a
      href={href}
      onClick={() => trackAppStoreClick(placement, href)}
      className={clsx('inline-flex shrink-0', className)}
    >
      <img
        src="/post0/app-store-badge.svg"
        alt="Download Post0 on the App Store"
        width={Math.round((height * 119.66407) / 40)}
        height={height}
        className="block"
        style={{ height, width: 'auto' }}
      />
    </a>
  );
};
