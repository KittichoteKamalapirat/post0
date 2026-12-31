import { FC, ReactNode } from 'react';
import Link from 'next/link';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';
import { launchpadButtonClassName } from '@post0/frontend/components/launchpad/launchpad.chrome';
import { loadLaunchpad } from '@post0/frontend/components/launchpad/launchpad.load';
import { LaunchpadModeButton } from '@post0/frontend/components/launchpad/launchpad.mode';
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
    <div className="flex min-h-screen flex-col bg-post0-canvas text-post0-ink">
      <header
        className={`flex min-h-[64px] items-center gap-[6px] ${widthClassName}`}
      >
        <Link
          href="/"
          className="me-auto flex min-h-[44px] items-center gap-[7px] rounded-[2px] text-[20px] font-[800] tracking-[-0.045em] focus-visible:ring-2 focus-visible:ring-post0-ink sm:text-[22px]"
        >
          <svg
            width="32"
            height="36"
            viewBox="96 84 320 356"
            aria-hidden="true"
          >
            <path
              d="M256 96c-66 0-106 50-106 116v130h212V212c0-66-40-116-106-116Z"
              fill="#fff"
              stroke="#000"
              strokeWidth="13"
            />
            <circle cx="212" cy="206" r="15" />
            <circle cx="300" cy="206" r="15" />
            <path
              d="M232 228h48l-24 32Z"
              fill="#ff8a1f"
              stroke="#ff8a1f"
              strokeWidth="16"
              strokeLinejoin="round"
            />
            <path
              d="M112 308 160 288 208 314 256 290 304 314 352 288 400 308C396 388 336 430 256 430S116 388 112 308Z"
              fill="#ff8a1f"
              stroke="#ff8a1f"
              strokeWidth="14"
              strokeLinejoin="round"
            />
          </svg>
          {LAUNCHPAD_NAME}
        </Link>
        <LaunchpadModeButton />
        <Link
          href="/new"
          className={`inline-flex h-[44px] px-[16px] text-[16px] ${launchpadButtonClassName}`}
        >
          Launch
        </Link>
      </header>
      <LaunchpadTape products={week?.products ?? []} />
      <main className="flex-1">{children}</main>
      <footer className="border-t border-post0-line">
        <div
          className={`flex flex-wrap justify-between gap-x-[32px] gap-y-[8px] py-[24px] text-[15px] text-post0-muted ${widthClassName}`}
        >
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
};
