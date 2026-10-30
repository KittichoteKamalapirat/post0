import { FC } from 'react';
import Link from 'next/link';
import {
  CUSTOMER_BRAND_NAME,
  CUSTOMER_LEGAL_NAME,
} from '@gitroom/helpers/configuration/brand.config';
import { AuthShellProps } from '@gitroom/frontend/components/design/types';
import { Eyebrow } from '@gitroom/frontend/components/design/primitives';

const destinations = [
  { name: 'Instagram', icon: '/post0/social/instagram.svg', top: '22%' },
  { name: 'TikTok', icon: '/post0/social/tiktok.svg', top: '50%' },
  { name: 'YouTube', icon: '/post0/social/youtube.svg', top: '78%' },
];

const Node: FC<{ left: string; top: string; size: number; children: any }> = ({
  left,
  top,
  size,
  children,
}) => (
  <div
    className="absolute -translate-x-1/2 -translate-y-1/2 bg-white rounded-full flex items-center justify-center shadow-[0_1px_2px_rgba(36,43,46,0.06)]"
    style={{ left, top, width: size, height: size }}
  >
    {children}
  </div>
);

// The iOS signed-out illustration: you, Post0, and the places a video goes.
const Hero: FC = () => (
  <div className="relative h-[300px] rounded-[32px] bg-[var(--post0-tint)]">
    <div className="absolute inset-y-0 start-[8%] end-[8%]">
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {[
          'M14 50 L50 50',
          'M50 50 L86 22',
          'M50 50 L86 50',
          'M50 50 L86 78',
        ].map((d) => (
          <path
            key={d}
            d={d}
            stroke="var(--post0-hair-strong)"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
            fill="none"
          />
        ))}
      </svg>
      <Node left="14%" top="50%" size={68}>
        <svg
          width="30"
          height="30"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="12"
            cy="8.5"
            r="3.75"
            stroke="var(--post0-ink)"
            strokeWidth="1.6"
          />
          <path
            d="M4.75 19.25c1.3-3.1 4.05-4.75 7.25-4.75s5.95 1.65 7.25 4.75"
            stroke="var(--post0-ink)"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </Node>
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[104px] h-[104px] rounded-[28px] bg-white flex items-center justify-center shadow-[0_8px_24px_rgba(36,43,46,0.08)]">
        <img src="/post0/logo.svg" alt="" className="w-[72px] h-[72px]" />
      </div>
      {destinations.map((destination) => (
        <Node key={destination.name} left="86%" top={destination.top} size={60}>
          <img
            src={destination.icon}
            alt={destination.name}
            className="w-[30px] h-[30px] object-contain"
          />
        </Node>
      ))}
    </div>
  </div>
);

export const AuthShell: FC<AuthShellProps> = ({ children }) => (
  <div className="min-h-screen w-full flex flex-col bg-[var(--post0-canvas)] text-[var(--post0-ink)]">
    <header className="w-full max-w-[1080px] mx-auto px-[24px] pt-[28px] lg:px-[48px] lg:pt-[36px]">
      <Eyebrow>{CUSTOMER_BRAND_NAME}</Eyebrow>
    </header>
    <main className="flex-1 w-full max-w-[1080px] mx-auto px-[24px] pt-[36px] pb-[40px] lg:px-[48px] lg:py-[48px] flex items-start lg:items-center gap-[88px]">
      <section className="hidden lg:flex flex-1 min-w-0 flex-col gap-[36px]">
        <Hero />
        <div className="flex flex-col gap-[14px]">
          <div className="text-[44px] leading-[1.05] font-[800] tracking-[-0.035em]">
            One video.
            <br />
            Everywhere you post.
          </div>
          <p className="text-[17px] leading-[1.45] text-[var(--post0-muted)] max-w-[420px]">
            Create once. Share to Instagram, TikTok, and YouTube from one place.
          </p>
        </div>
      </section>
      <div className="w-full max-w-[400px] mx-auto lg:mx-0 lg:shrink-0 flex">
        {children}
      </div>
    </main>
    <footer className="w-full max-w-[1080px] mx-auto px-[24px] pb-[28px] lg:px-[48px] flex flex-wrap items-center gap-x-[16px] gap-y-[6px] text-[12px] text-[var(--post0-muted)]">
      <span className="me-auto">
        © {new Date().getFullYear()} {CUSTOMER_LEGAL_NAME}. All rights reserved.
      </span>
      <Link href="/terms" className="hover:text-[var(--post0-ink)]">
        Terms of Service
      </Link>
      <Link href="/privacy" className="hover:text-[var(--post0-ink)]">
        Privacy Policy
      </Link>
    </footer>
  </div>
);
