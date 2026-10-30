'use client';

import { FC, ReactNode, useMemo } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { usePathname } from 'next/navigation';
import { CUSTOMER_BRAND_NAME } from '@gitroom/helpers/configuration/brand.config';
import { useVisibleMenu } from '@gitroom/frontend/components/layout/top.menu';
import { AppShellProps } from '@gitroom/frontend/components/design/types';
import { Eyebrow } from '@gitroom/frontend/components/design/primitives';

type NavItem = ReturnType<typeof useVisibleMenu>['primary'][number];

const NavRow: FC<{ item: NavItem; active: boolean }> = ({ item, active }) => {
  const className = clsx(
    'w-full h-[40px] flex items-center gap-[12px] px-[12px] rounded-[12px] text-[15px] font-[500] text-start transition-colors',
    '[&_svg]:w-[20px] [&_svg]:h-[20px]',
    active
      ? 'bg-white text-[var(--post0-ink)] shadow-[0_1px_2px_rgba(36,43,46,0.06)]'
      : 'text-[var(--post0-muted)] hover:text-[var(--post0-ink)] hover:bg-[var(--post0-row-hover)]'
  );
  const content = (
    <>
      <span className="w-[22px] h-[22px] shrink-0 flex items-center justify-center">
        {item.icon}
      </span>
      <span className="truncate mobile:hidden">{item.name}</span>
    </>
  );
  if (item.onClick) {
    return (
      <button type="button" onClick={item.onClick} className={className}>
        {content}
      </button>
    );
  }
  return (
    <Link
      prefetch={true}
      href={item.path}
      {...(item.path.indexOf('http') === 0 && { target: '_blank' })}
      className={className}
      aria-current={active ? 'page' : undefined}
    >
      {content}
    </Link>
  );
};

// A round white button around a header utility; collapses when the utility
// renders nothing (streak, extension and feedback are often empty).
const Utility: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="empty:hidden relative h-[40px] min-w-[40px] px-[9px] rounded-full bg-white border border-[var(--post0-hair)] flex items-center justify-center text-[var(--post0-muted)] hover:text-[var(--post0-ink)] transition-colors">
    {children}
  </div>
);

export const AppShell: FC<AppShellProps> = ({ title, utilities, children }) => {
  const pathname = usePathname();
  const { primary, secondary } = useVisibleMenu();
  const today = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }),
    []
  );

  return (
    <div className="flex-1 flex bg-[var(--post0-canvas)] text-[var(--post0-ink)]">
      <aside className="blurMe sticky top-0 h-screen w-[232px] mobile:w-[76px] shrink-0 flex flex-col px-[16px] pt-[28px] pb-[20px]">
        <div className="flex items-center gap-[10px] px-[12px] h-[32px]">
          <img
            src="/post0/logo.svg"
            alt=""
            className="w-[28px] h-[28px] rounded-[8px] mix-blend-multiply"
          />
          <Eyebrow className="mobile:hidden">{CUSTOMER_BRAND_NAME}</Eyebrow>
        </div>
        <nav className="mt-[32px] flex flex-col gap-[2px] flex-1">
          {primary.map((item) => (
            <NavRow
              key={item.name}
              item={item}
              active={pathname.indexOf(item.path) === 0}
            />
          ))}
        </nav>
        <nav className="flex flex-col gap-[2px]">
          {secondary.map((item) => (
            <NavRow
              key={item.name}
              item={item}
              active={pathname.indexOf(item.path) === 0}
            />
          ))}
        </nav>
      </aside>
      <div className="flex-1 min-w-0 flex flex-col pe-[24px] pb-[24px]">
        <header className="blurMe flex items-end gap-[16px] pt-[28px] pb-[20px]">
          <div className="flex-1 min-w-0">
            <Eyebrow className="text-[var(--post0-muted)] tracking-[0.14em]">
              {today}
            </Eyebrow>
            <div className="mt-[6px] text-[34px] leading-[1.1] font-[800] tracking-[-0.03em] truncate">
              {title}
            </div>
          </div>
          <div className="flex items-center gap-[8px]">
            <Utility>{utilities.streak}</Utility>
            <Utility>{utilities.organization}</Utility>
            <Utility>{utilities.extension}</Utility>
            <Utility>{utilities.feedback}</Utility>
            <Utility>{utilities.language}</Utility>
            <Utility>{utilities.notifications}</Utility>
          </div>
        </header>
        <div className="post0-page blurMe flex flex-1 gap-[16px]">
          {children}
        </div>
      </div>
    </div>
  );
};
