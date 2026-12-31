'use client';

import { setCookie } from 'react-use-cookie';
import { LAUNCHPAD_MODE } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

// Light or dark is a mark on <html>, so moving between pages keeps it. The
// cookie lets the server draw the next visit right from the start
const switchMode = () => {
  const html = document.documentElement;
  const now =
    html.dataset.mode ??
    (window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light');
  html.dataset.mode = now === 'dark' ? 'light' : 'dark';
  setCookie(LAUNCHPAD_MODE, html.dataset.mode, {
    days: 365,
    SameSite: 'Lax',
    path: '/',
  });
};

// Which of the two is showing is only known in the browser, so the styles pick
// the icon (launchpad.scss)
export const LaunchpadModeButton = () => (
  <button
    type="button"
    onClick={switchMode}
    aria-label="Switch between light and dark"
    className="flex h-[44px] w-[44px] items-center justify-center rounded-[2px] focus-visible:ring-2 focus-visible:ring-post0-ink"
  >
    <svg
      className="launchpad-sun"
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" />
    </svg>
    <svg
      className="launchpad-moon"
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 14.2A8.3 8.3 0 0 1 9.8 4 8.3 8.3 0 1 0 20 14.2z" />
    </svg>
  </button>
);
