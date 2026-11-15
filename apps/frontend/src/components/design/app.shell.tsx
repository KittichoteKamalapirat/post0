'use client';

import { FC, ReactNode, useEffect, useState } from 'react';
import clsx from 'clsx';
import { usePathname } from 'next/navigation';
import { CUSTOMER_BRAND_NAME } from '@gitroom/helpers/configuration/brand.config';
import { useVisibleMenu } from '@gitroom/frontend/components/layout/top.menu';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { AppShellProps } from '@gitroom/frontend/components/design/types';
import {
  Brand,
  ListRow,
  SectionLabel,
} from '@gitroom/frontend/components/design/primitives';

type NavItem = ReturnType<typeof useVisibleMenu>['primary'][number];

const NavRows: FC<{ items: NavItem[]; pathname: string }> = ({
  items,
  pathname,
}) => (
  <>
    {items.map((item) => (
      <ListRow
        key={item.name}
        icon={item.icon}
        label={item.name}
        active={pathname.indexOf(item.path) === 0}
        {...(item.onClick
          ? { onClick: item.onClick }
          : { href: item.path, external: item.path.indexOf('http') === 0 })}
      />
    ))}
  </>
);

// A header utility; collapses when the utility renders nothing (streak,
// invoices, extension and feedback are often empty).
const Utility: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="empty:hidden relative h-[32px] min-w-[32px] px-[7px] rounded-full bg-white border border-post0-line flex items-center justify-center text-post0-muted hover:text-post0-ink transition-colors [&_svg]:max-w-[18px] [&_svg]:max-h-[18px]">
    {children}
  </div>
);

const Me: FC = () => {
  const user = useUser();
  const name = user?.name || user?.email || '';
  return (
    <div className="mt-auto flex items-center gap-[10px] p-[10px]">
      <div className="w-[28px] h-[28px] shrink-0 rounded-full bg-post0-fill-strong text-post0-ink flex items-center justify-center text-[12px] font-[600] uppercase">
        {name.slice(0, 1)}
      </div>
      <div className="min-w-0 text-[14px] leading-[1.25]">
        <div className="truncate">{name}</div>
        {user?.name && user?.email && (
          <div className="truncate text-[12px] text-post0-muted">
            {user.email}
          </div>
        )}
      </div>
    </div>
  );
};

export const AppShell: FC<AppShellProps> = ({ title, utilities, children }) => {
  const pathname = usePathname();
  const { primary, secondary } = useVisibleMenu();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  return (
    <div className="flex-1 flex bg-post0-canvas text-post0-ink">
      {menuOpen && (
        <div
          className="hidden mobile:block fixed inset-0 bg-newBackdrop opacity-40 z-[490]"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside
        className={clsx(
          'blurMe sticky top-0 h-screen w-[232px] shrink-0 flex flex-col gap-[2px] px-[12px] py-[18px] border-e border-post0-hair overflow-y-auto',
          'mobile:fixed mobile:start-0 mobile:z-[491] mobile:bg-post0-canvas',
          !menuOpen && 'mobile:hidden'
        )}
      >
        <div className="px-[8px] pt-[4px] pb-[16px]">
          <Brand name={CUSTOMER_BRAND_NAME} />
        </div>
        {/* a page's own sidebar content, such as the calendar's lists */}
        <div
          id="app-shell-nav"
          className="flex flex-col gap-[2px] empty:hidden"
        />
        <SectionLabel className="px-[10px] pt-[14px] pb-[6px]">
          Workspace
        </SectionLabel>
        <NavRows items={[...primary, ...secondary]} pathname={pathname} />
        <Me />
      </aside>
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="blurMe relative h-[60px] shrink-0 flex items-center gap-[10px] px-[28px] mobile:px-[16px]">
          <button
            type="button"
            className="hidden mobile:flex items-center justify-center w-[32px] h-[32px] -ms-[6px] rounded-full text-post0-muted hover:text-post0-ink hover:bg-post0-fill"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path
                d="M3 6H21M3 12H21M3 18H21"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
          <div className="flex-1 min-w-0 text-[20px] font-[700] tracking-[-0.02em]">
            {title}
          </div>
          <div className="flex items-center gap-[8px]">
            <Utility>{utilities.streak}</Utility>
            <Utility>{utilities.organization}</Utility>
            <Utility>{utilities.invoices}</Utility>
            <Utility>{utilities.extension}</Utility>
            <Utility>{utilities.feedback}</Utility>
            <Utility>{utilities.language}</Utility>
            <Utility>{utilities.notifications}</Utility>
          </div>
        </header>
        <div className="post0-page blurMe flex flex-1 min-w-0 gap-[16px] px-[28px] pb-[24px] mobile:px-[12px] mobile:flex-col">
          {children}
        </div>
      </div>
    </div>
  );
};
