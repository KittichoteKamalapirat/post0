'use client';

import { FC, ReactNode, useEffect, useState } from 'react';
import clsx from 'clsx';
import { usePathname } from 'next/navigation';
import { useClickOutside } from '@mantine/hooks';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useLogout } from '@post0/frontend/components/layout/logout.component';
import { CUSTOMER_BRAND_NAME } from '@post0/helpers/configuration/brand.config';
import { useVisibleMenu } from '@post0/frontend/components/layout/top.menu';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { AppShellProps } from '@post0/frontend/components/design/types';
import {
  Brand,
  ListRow,
  SectionLabel,
} from '@post0/frontend/components/design/primitives';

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
// invoices and feedback are often empty).
const Utility: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="empty:hidden relative h-[32px] min-w-[32px] px-[7px] rounded-full bg-white border border-post0-line flex items-center justify-center text-post0-muted hover:text-post0-ink transition-colors [&_svg]:max-w-[18px] [&_svg]:max-h-[18px]">
    {children}
  </div>
);

// The account row at the foot of the sidebar opens a menu above it with
// the person's email, Settings and Log out.
const Me: FC = () => {
  const user = useUser();
  const t = useT();
  const logout = useLogout();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  const pathname = usePathname();
  const name = user?.name || user?.email || '';

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div ref={ref} className="relative mt-auto pt-[8px]">
      {open && (
        <div
          role="menu"
          className="absolute z-[20] bottom-[calc(100%+4px)] start-0 end-0 bg-white border border-post0-line rounded-[12px] p-[4px] flex flex-col shadow-[0_8px_24px_rgba(36,43,46,0.12)]"
        >
          <div className="px-[10px] pt-[8px] pb-[10px] mb-[4px] border-b border-post0-hair text-[13px] leading-[1.3]">
            <div className="truncate font-[600]">{name}</div>
            {user?.email && user.email !== name && (
              <div className="truncate text-[12px] text-post0-muted">
                {user.email}
              </div>
            )}
          </div>
          <ListRow
            icon={<SettingsIcon />}
            label={t('settings', 'Settings')}
            href="/settings"
          />
          <div className="h-px bg-post0-hair my-[4px]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              logout();
            }}
            className="w-full h-[32px] flex items-center gap-[10px] px-[10px] rounded-[8px] text-[14px] text-start text-post0-accent hover:bg-post0-hover outline-none focus-visible:ring-2 focus-visible:ring-post0-ink [&_svg]:w-[16px] [&_svg]:h-[16px]"
          >
            <span className="w-[18px] h-[18px] shrink-0 flex items-center justify-center">
              <LogoutIcon />
            </span>
            {t('logout', 'Log out')}
          </button>
        </div>
      )}
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={clsx(
          'w-full flex items-center gap-[10px] p-[10px] rounded-[10px] text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-post0-ink',
          open ? 'bg-post0-fill' : 'hover:bg-post0-fill'
        )}
      >
        <div className="w-[28px] h-[28px] shrink-0 rounded-full bg-post0-fill-strong text-post0-ink flex items-center justify-center text-[12px] font-[600] uppercase">
          {name.slice(0, 1)}
        </div>
        <div className="flex-1 min-w-0 text-[14px] leading-[1.25]">
          <div className="truncate">{name}</div>
          {user?.name && user?.email && (
            <div className="truncate text-[12px] text-post0-muted">
              {user.email}
            </div>
          )}
        </div>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          className="shrink-0 text-post0-muted"
        >
          <path
            d="M8 10L12 6L16 10M8 14L12 18L16 14"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
};

const SettingsIcon: FC = () => (
  <svg viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.7" />
    <path
      d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"
      stroke="currentColor"
      strokeWidth="1.7"
    />
  </svg>
);

const LogoutIcon: FC = () => (
  <svg viewBox="0 0 24 24" fill="none">
    <path
      d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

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
