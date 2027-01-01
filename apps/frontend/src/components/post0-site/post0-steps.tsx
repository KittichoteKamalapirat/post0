import type { CSSProperties, ReactNode } from 'react';
import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';

// The homepage "How to post one video to every channel" cards, each with a
// small looping scene of its step. Platform icons stay still at full size and
// opacity (brand rules); only the checks, video card and labels around them
// animate. Without motion, every scene shows its finished state.

const scenePlatforms = [
  { identifier: 'tiktok', name: 'TikTok' },
  { identifier: 'instagram', name: 'Instagram' },
  { identifier: 'youtube', name: 'YouTube' },
  { identifier: 'facebook', name: 'Facebook' },
  { identifier: 'threads', name: 'Threads' },
  { identifier: 'pinterest', name: 'Pinterest' },
];

const loop = (name: string, delay = 0): CSSProperties => ({
  animationName: name,
  animationDuration: '6s',
  animationIterationCount: 'infinite',
  animationFillMode: 'backwards',
  animationTimingFunction: 'ease',
  animationDelay: `${delay}s`,
});

// Animations run only for people who have not asked for reduced motion.
export const Moving = ({
  style,
  className,
  children,
}: {
  style: CSSProperties;
  className?: string;
  children?: ReactNode;
}) => (
  <span
    className={`motion-reduce:!animate-none ${className ?? ''}`}
    style={style}
  >
    {children}
  </span>
);

export const Check = ({ className }: { className?: string }) => (
  <span
    className={`flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#1f8a4c] ${
      className ?? ''
    }`}
  >
    <svg
      width="10"
      height="10"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="m2.5 6.2 2.3 2.3 4.7-5"
        stroke="#fff"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  </span>
);

const ConnectScene = () => (
  <div className="grid grid-cols-3 gap-3">
    {scenePlatforms.map((platform, index) => (
      <div
        key={platform.identifier}
        className="relative flex h-[56px] w-[56px] items-center justify-center rounded-[14px] bg-white shadow-[0_6px_18px_rgba(60,40,10,0.08)]"
      >
        <PlatformIcon identifier={platform.identifier} size={36} />
        <Moving
          className="absolute -bottom-1.5 -right-1.5"
          style={loop('post0-step-pop', index * 0.15)}
        >
          <Check />
        </Moving>
      </div>
    ))}
  </div>
);

const PickScene = () => (
  <Moving
    className="flex w-[250px] items-center gap-3.5 rounded-[14px] bg-white p-3 shadow-[0_8px_24px_rgba(60,40,10,0.08)]"
    style={loop('post0-step-rise')}
  >
    <span className="relative block h-24 w-16 shrink-0 overflow-hidden rounded-[10px]">
      <img
        src="/post0/week/christmas-soup.jpg"
        alt=""
        className="h-full w-full object-cover"
      />
      <span className="absolute inset-0 m-auto flex h-6 w-6 items-center justify-center rounded-full bg-white/85">
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M2 1v8l7-4z" fill="#151515" />
        </svg>
      </span>
    </span>
    <span className="grid flex-1 gap-2">
      {['100%', '80%', '55%'].map((width, index) => (
        <Moving
          key={width}
          className="block h-2 origin-left rounded bg-[#ece5d9]"
          style={{ width, ...loop('post0-step-type', index * 0.25) }}
        />
      ))}
      <Moving
        className="text-[11px] font-bold text-[#1f8a4c]"
        style={loop('post0-step-fade')}
      >
        Caption fits every channel
      </Moving>
    </span>
  </Moving>
);

const PostScene = () => (
  <div className="grid w-[250px] gap-2 rounded-[14px] bg-white px-3 py-2.5 shadow-[0_8px_24px_rgba(60,40,10,0.08)]">
    {scenePlatforms.slice(0, 4).map((platform, index) => (
      <div
        key={platform.identifier}
        className="flex items-center gap-2.5 text-[13px] font-semibold"
      >
        <span className="flex w-[42px] shrink-0 justify-center">
          <PlatformIcon identifier={platform.identifier} size={29} />
        </span>
        {platform.name}
        <span className="relative ml-auto h-5 w-[76px] text-right text-xs">
          <Moving
            className="absolute right-0 top-0.5 text-[#78716c] opacity-0"
            style={loop('post0-step-out', index * 0.35)}
          >
            Posting…
          </Moving>
          <Moving
            className="absolute right-0 top-0 flex items-center gap-1.5 text-[#1f8a4c]"
            style={loop('post0-step-in', index * 0.35)}
          >
            <Check />
            Posted
          </Moving>
        </span>
      </div>
    ))}
  </div>
);

const steps = [
  {
    title: 'Connect your accounts',
    detail: 'Choose a channel and sign in with its official login.',
    scene: <ConnectScene />,
  },
  {
    title: 'Pick your video',
    detail: 'Upload it once, write the caption and check each channel.',
    scene: <PickScene />,
  },
  {
    title: 'Post now or schedule',
    detail:
      'Publish right away or pick a time, then see the result per channel.',
    scene: <PostScene />,
  },
];

export const Post0Steps = () => (
  <ol className="mt-10 grid gap-4 md:grid-cols-3">
    {steps.map((step, index) => (
      <li
        key={step.title}
        className="overflow-hidden rounded-[16px] border border-[#e5dfd5] bg-white"
      >
        <div
          aria-hidden="true"
          className="flex h-[200px] items-center justify-center bg-[#f4efe6]"
        >
          {step.scene}
        </div>
        <div className="px-6 pb-6 pt-5">
          <span className="text-[13px] font-bold text-[#78716c]">
            Step {index + 1}
          </span>
          <h3 className="mt-1 text-lg font-semibold">{step.title}</h3>
          <p className="mt-2 leading-7 text-[#625f58]">{step.detail}</p>
        </div>
      </li>
    ))}
  </ol>
);
