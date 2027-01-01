import { FC, ReactNode } from 'react';
import Link from 'next/link';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';
import {
  LaunchpadCoco,
  LaunchpadSea,
} from '@post0/frontend/components/launchpad/launchpad.beach';
import { launchpadButtonClassName } from '@post0/frontend/components/launchpad/launchpad.chrome';
import { loadLaunchpad } from '@post0/frontend/components/launchpad/launchpad.load';
import { LaunchpadTape } from '@post0/frontend/components/launchpad/launchpad.tape';
import {
  LAUNCHPAD_NAME,
  LaunchpadWeek,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

const widthClassName = 'mx-auto w-full max-w-[1080px] px-[16px] sm:px-[24px]';

export const LaunchpadPage: FC<{ children: ReactNode }> = async ({
  children,
}) => {
  // the sliding bar is an extra: a page never fails because of it
  const week = await loadLaunchpad<LaunchpadWeek>('').catch((): null => null);
  return (
    <div className="launchpad-sky flex min-h-screen flex-col text-post0-ink">
      <header
        className={`flex min-h-[64px] items-center gap-[6px] ${widthClassName}`}
      >
        <Link
          href="/"
          className="launchpad-display me-auto flex min-h-[44px] items-center gap-[8px] rounded-[8px] text-[23px] focus-visible:ring-2 focus-visible:ring-post0-ink"
        >
          <LaunchpadCoco />
          {LAUNCHPAD_NAME}
        </Link>
        <Link
          href="/new"
          className={`inline-flex h-[44px] px-[18px] text-[16px] ${launchpadButtonClassName}`}
        >
          Launch
        </Link>
      </header>
      <LaunchpadTape products={week?.products ?? []} />
      <main className="relative flex-1">{children}</main>
      <LaunchpadSea />
      <footer className="bg-[color:var(--launchpad-sand)] text-[color:var(--launchpad-sand-ink)]">
        <div
          className={`flex flex-wrap justify-between gap-x-[32px] gap-y-[8px] pb-[56px] pt-[22px] text-[15px] ${widthClassName}`}
        >
          <span>
            {LAUNCHPAD_NAME} is made by{' '}
            <a href={process.env.FRONTEND_URL} className="font-[800] underline">
              {POST0_SITE.name}
            </a>
            , which schedules your social posts.
          </span>
          <nav className="flex flex-wrap gap-x-[20px] gap-y-[8px]">
            <Link href="/mine" className="hover:underline">
              Your launches
            </Link>
            <Link href="/connect" className="hover:underline">
              Use it from your AI app
            </Link>
            <a
              href={`${process.env.FRONTEND_URL}/terms`}
              className="hover:underline"
            >
              Terms
            </a>
            <Link href="/privacy" className="hover:underline">
              Privacy
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
};
