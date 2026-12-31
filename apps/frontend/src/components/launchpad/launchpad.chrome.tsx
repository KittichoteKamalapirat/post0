import type { Metadata } from 'next';
import { FC } from 'react';
import { notFound } from 'next/navigation';
import {
  LAUNCHPAD_NAME,
  LaunchpadProductView,
  launchpadUrl,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

export const launchpadMetadata = (
  title: string,
  description: string
): Metadata => ({
  title: `${title} | ${LAUNCHPAD_NAME}`,
  description,
  // stays out of search until the site is released
  robots: { index: false, follow: false },
});

export const assertLaunchpad = () => {
  if (!launchpadUrl()) {
    notFound();
  }
};

// A week is named by its Monday, YYYY-MM-DD. `days` later is another day of it
export const launchpadDay = (week: string, days = 0) => {
  const date = new Date(`${week}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
};

const buttonClassName =
  'items-center justify-center rounded-full transition-[transform,background-color] active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-post0-ink focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none';
export const launchpadButtonClassName = `${buttonClassName} bg-[color:var(--launchpad-coral)] font-[800] text-[color:var(--launchpad-coral-ink)] shadow-[0_4px_0_var(--launchpad-coral-edge)] hover:bg-[#ff7c5e]`;
export const launchpadOutlineClassName = `${buttonClassName} border border-post0-chevron bg-white font-[700] text-post0-ink hover:bg-post0-hover`;
// The one that is on, in a row of choices
export const launchpadChosenClassName = `${buttonClassName} border border-post0-ink bg-post0-ink font-[700] text-white`;
export const launchpadCardClassName =
  'rounded-[22px] bg-white shadow-[0_5px_0_#0d4a5e1f]';
export const launchpadHeadingClassName =
  'launchpad-display text-[color:var(--launchpad-sea)]';

// The first letter stands in for a product that has no logo
export const LaunchpadLogo: FC<{
  product: Pick<LaunchpadProductView, 'name' | 'logo'>;
  className: string;
}> = ({ product, className }) =>
  product.logo ? (
    <img
      src={product.logo}
      alt=""
      className={`shrink-0 rounded-[16px] bg-white object-cover ring-1 ring-post0-line ${className}`}
    />
  ) : (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-[16px] bg-post0-fill-strong text-[26px] font-[800] ${className}`}
    >
      {[...product.name][0]}
    </span>
  );

export const launchpadTitleClassName = `${launchpadHeadingClassName} text-[32px] leading-[1.1] [overflow-wrap:anywhere] [text-wrap:balance] sm:text-[38px]`;
