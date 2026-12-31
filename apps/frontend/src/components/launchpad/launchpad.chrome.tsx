import type { Metadata } from 'next';
import { FC, ReactNode } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';
import { pillPrimaryClassName } from '@post0/frontend/components/design/primitives';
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

export const LaunchpadPage: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="flex min-h-screen flex-col bg-[#fbf9f5] text-post0-ink">
    <header className="mx-auto flex w-full max-w-[1000px] items-center justify-between gap-[12px] px-[20px] py-[16px]">
      <Link
        href="/"
        className="flex min-h-[44px] items-center gap-[10px] rounded-[8px] text-[19px] font-[700] outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
      >
        <svg width="38" height="30" viewBox="0 0 76 60" aria-hidden="true">
          <path
            d="M2 20C16 6 30 10 38 28 46 10 60 6 74 20 61 17 51 24 45 38L38 54 31 38C25 24 15 17 2 20z"
            fill="currentColor"
          />
          <path d="M34 45h8l-4 11z" fill="#ff8a5c" />
        </svg>
        {LAUNCHPAD_NAME}
      </Link>
      <Link
        href="/new"
        className={`inline-flex h-[44px] px-[18px] text-[15px] ${pillPrimaryClassName}`}
      >
        Launch
      </Link>
    </header>
    <main className="flex-1">{children}</main>
    <footer className="border-t border-post0-line bg-white">
      <div className="mx-auto flex max-w-[1000px] flex-wrap justify-between gap-x-[32px] gap-y-[8px] px-[20px] py-[24px] text-[15px] text-post0-muted">
        <span>
          {LAUNCHPAD_NAME} is made by{' '}
          <a
            href={process.env.FRONTEND_URL}
            className="font-[600] text-post0-ink underline"
          >
            {POST0_SITE.name}
          </a>
          , which schedules your social posts.
        </span>
        <Link href="/mine" className="hover:text-post0-ink">
          Your launches
        </Link>
      </div>
    </footer>
  </div>
);

// The first letter stands in for a product that has no logo
export const LaunchpadLogo: FC<{
  product: Pick<LaunchpadProductView, 'name' | 'logo'>;
  className: string;
}> = ({ product, className }) =>
  product.logo ? (
    <img
      src={product.logo}
      alt=""
      className={`shrink-0 bg-white object-cover ${className}`}
    />
  ) : (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center bg-post0-fill-strong text-[26px] font-[700] ${className}`}
    >
      {[...product.name][0]}
    </span>
  );

export const launchpadTitleClassName =
  'text-[34px] font-[700] leading-[1.08] tracking-[-0.02em] [overflow-wrap:anywhere] [text-wrap:balance] sm:text-[46px]';
