'use client';

import { useEffect, useState } from 'react';

// Directories that list Post0 for free in return for a followed link. Keep
// every link in the server HTML, never nofollow: the directories check for it.
const BADGES = [
  {
    name: 'Fazier',
    href: 'https://fazier.com',
    src: '/post0/badges/fazier.svg',
    width: 135,
  },
  {
    name: 'Twelve Tools',
    href: 'https://twelve.tools',
    src: '/post0/badges/twelve-tools.svg',
    width: 119,
  },
  {
    name: 'Startup Fame',
    href: 'https://startupfa.me',
    src: '/post0/badges/startup-fame.webp',
    width: 101,
  },
  {
    name: 'Better Launch',
    href: 'https://www.betterlaunch.co/product/post0',
    src: '/post0/badges/better-launch.svg',
    width: 114,
  },
  {
    name: 'Launch Llama',
    href: 'https://tools.launchllama.co/products/post0',
    src: '/post0/badges/launch-llama.webp',
    width: 121,
  },
  {
    name: 'ProductPerch',
    href: 'https://productperch.com/products/post0/?ref=badge',
    src: '/post0/badges/product-perch.svg',
    width: 130,
  },
  {
    name: 'SaaSquirrel',
    href: 'https://www.saasquirrel.com/?utm_source=badge&utm_medium=referral',
    // Its check did not find a self-hosted copy, so this is its own image.
    src: 'https://www.saasquirrel.com/badge/94ed5c85-757e-4f38-be07-9241768c7de7.svg?v=3&theme=white',
    alt: 'Discover us on SaaSquirrel',
    width: 117,
  },
  // Launchtory has no badge of its own, and AppLauncher's own one goes stale
  // on launch day, so these are drawn below.
  {
    name: 'Launchtory',
    href: 'https://launchtory.com/projects/post0-ai',
    src: '/post0/badges/launchtory.svg',
  },
  {
    name: 'AppLauncher',
    href: 'https://applauncher.dev/apps/post0/',
    src: '/post0/badges/applauncher.svg',
  },
];

// The -25% in the marquee-left keyframes moves the track by one of these sets.
const SETS = 4;

const BadgeSet = ({ copy }: { copy: boolean }) => (
  <ul
    aria-hidden={copy || undefined}
    className={`flex shrink-0 items-center ${
      copy ? '' : 'motion-reduce:shrink motion-reduce:flex-wrap'
    }`}
  >
    {BADGES.map((badge) => (
      <li key={badge.name} className="px-5 py-1.5">
        <a
          href={badge.href}
          target="_blank"
          rel="noopener"
          tabIndex={copy ? -1 : undefined}
          className="block rounded-[6px] outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
        >
          {badge.width ? (
            <img
              src={badge.src}
              alt={badge.alt || `Featured on ${badge.name}`}
              width={badge.width}
              height={32}
              className="h-8 max-w-none"
            />
          ) : (
            <span className="flex h-8 items-center gap-2 whitespace-nowrap rounded-[6px] border border-[#e0e0e0] bg-white pe-3 ps-2 text-[#111]">
              <img src={badge.src} alt="" width={20} height={20} />
              <span>
                <span className="block text-[8px] font-semibold uppercase leading-[9px] text-[#6f6f6f]">
                  Featured on
                </span>{' '}
                <span className="block text-[13px] font-bold leading-[14px]">
                  {badge.name}
                </span>
              </span>
            </span>
          )}
        </a>
      </li>
    ))}
  </ul>
);

// A slow, small row of directory badges. The server sends each link once; the
// copies that make the loop seamless are added in the browser. It stops on
// hover, on keyboard focus, with the button, and for reduced motion.
export const Post0Badges = () => {
  const [moving, setMoving] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    setMoving(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);

  return (
    <div className="flex items-center gap-2">
      <div
        // The track drifts left, so it must start at the left in RTL languages too.
        className={`group min-w-0 flex-1 overflow-hidden [direction:ltr] ${
          moving
            ? '[mask-image:linear-gradient(90deg,transparent,#000_9%,#000_91%,transparent)]'
            : ''
        }`}
      >
        <div
          className={
            moving
              ? `flex w-max animate-marqueeLeft group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused] ${
                  paused ? '[animation-play-state:paused]' : ''
                }`
              : 'flex'
          }
        >
          {Array.from({ length: moving ? SETS : 1 }, (_, index) => (
            <BadgeSet key={index} copy={index > 0} />
          ))}
        </div>
      </div>
      {moving && (
        <button
          type="button"
          onClick={() => setPaused(!paused)}
          aria-label={paused ? 'Play badges' : 'Pause badges'}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#78716c] outline-none hover:text-[#151515] focus-visible:ring-2 focus-visible:ring-post0-ink"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d={paused ? 'M3 1.5v11l9-5.5z' : 'M3 2h3v10H3zM8 2h3v10H8z'} />
          </svg>
        </button>
      )}
    </div>
  );
};
