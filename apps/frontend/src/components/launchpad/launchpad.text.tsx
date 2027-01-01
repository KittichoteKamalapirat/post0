import { FC, ReactNode } from 'react';
import {
  launchpadHeadingClassName,
  launchpadTitleClassName,
} from '@post0/frontend/components/launchpad/launchpad.chrome';
import { Post0CopyButton } from '@post0/frontend/components/post0-site/post0-copy-button';

// A page of the launch site that is read, and not a list of products
export const LaunchpadText: FC<{
  title: string;
  intro: ReactNode;
  children: ReactNode;
}> = ({ title, intro, children }) => (
  <div className="mx-auto max-w-[760px] px-[16px] pb-[48px] pt-[20px] text-[17px] leading-[1.55] [overflow-wrap:anywhere]">
    <h1 className={launchpadTitleClassName}>{title}</h1>
    <p className="mt-[14px] text-[19px] leading-[1.4]">{intro}</p>
    {children}
  </div>
);

export const LaunchpadSection: FC<{ title: string; children: ReactNode }> = ({
  title,
  children,
}) => (
  <section className="mt-[32px]">
    <h2 className={`mb-[10px] text-[22px] ${launchpadHeadingClassName}`}>
      {title}
    </h2>
    {children}
  </section>
);

// Something to copy, next to its button
export const LaunchpadCode: FC<{ children: string }> = ({ children }) => (
  <span className="mt-[8px] flex items-center gap-[8px]">
    <code className="flex min-h-[48px] min-w-0 flex-1 items-center rounded-[16px] border border-post0-line bg-white px-[12px] text-[14px]">
      {children}
    </code>
    <Post0CopyButton
      text={children}
      className="border-post0-chevron bg-white hover:bg-post0-hover"
    />
  </span>
);
