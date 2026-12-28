'use client';

import { FC, Fragment, ReactNode, useEffect, useState } from 'react';
import { ExternalLink, Plus, User } from 'lucide-react';
import clsx from 'clsx';
import { BillingShortcut, useBillingShortcutVisible } from '../billing/billing-shortcut';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useClickOutside } from '@mantine/hooks';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useLogout } from '@post0/frontend/components/layout/logout.component';
import { CUSTOMER_BRAND_NAME } from '@post0/helpers/configuration/brand.config';
import {
  useCurrentPath,
  usePlaces,
  useVisibleMenu,
} from '@post0/frontend/components/layout/top.menu';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { AppShellProps } from '@post0/frontend/components/design/types';
import {
  Brand,
  ListRow,
  pillPrimaryClassName,
  SectionLabel,
  Skeleton,
} from '@post0/frontend/components/design/primitives';

type NavItem = ReturnType<typeof useVisibleMenu>['primary'][number];
type Place = ReturnType<typeof usePlaces>[number];

const NavRows: FC<{ items: NavItem[]; current?: string }> = ({
  items,
  current,
}) => (
  <>
    {items.map((item) => (
      <ListRow
        key={item.name}
        icon={item.icon}
        label={item.name}
        active={item.path === current}
        {...(item.onClick
          ? { onClick: item.onClick }
          : { href: item.path, external: item.path.indexOf('http') === 0 })}
      />
    ))}
  </>
);

// A header utility; collapses when the utility renders nothing (invoices
// and feedback are often empty).
const Utility: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="empty:hidden relative h-[32px] min-w-[32px] mobile:h-[40px] mobile:min-w-[40px] px-[7px] rounded-full bg-white border border-post0-line flex items-center justify-center text-post0-muted hover:text-post0-ink transition-colors [&_svg]:max-w-[18px] [&_svg]:max-h-[18px]">
    {children}
  </div>
);

// Who is signed in, then the given rows, then Log out. The sidebar's
// account popover and the mobile account sheet both show it.
const AccountMenu: FC<{ rows?: ReactNode; onClose: () => void }> = ({
  rows,
  onClose,
}) => {
  const user = useUser();
  const t = useT();
  const logout = useLogout();
  const name = user?.name || user?.email || '';

  return (
    <>
      <div className="px-[10px] pt-[8px] pb-[10px] mb-[4px] border-b border-post0-hair text-[13px] leading-[1.3]">
        <div className="truncate font-[600]">{name}</div>
        {user?.email && user.email !== name && (
          <div className="truncate text-[12px] text-post0-muted">
            {user.email}
          </div>
        )}
      </div>
      <Link
        href="/profile"
        onClick={onClose}
        className="flex items-center gap-[10px] px-[10px] h-[32px] rounded-[8px] text-[14px] hover:bg-post0-hover focus-visible:ring-2 focus-visible:ring-post0-ink"
      >
        <User size={18} aria-hidden />
        {t('my_profile', 'My profile')}
      </Link>
      {rows}
      <Link
        href="/"
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClose}
        className="flex items-center gap-[10px] px-[10px] h-[32px] rounded-[8px] text-[14px] hover:bg-post0-hover focus-visible:ring-2 focus-visible:ring-post0-ink"
      >
        <ExternalLink size={18} aria-hidden />
        {t('visit_website', 'Visit website')}
      </Link>
      <div className="h-px bg-post0-hair my-[4px]" />
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          logout();
        }}
        className="w-full h-[32px] flex items-center gap-[10px] px-[10px] rounded-[8px] text-[14px] text-start text-post0-ink hover:bg-post0-hover outline-none focus-visible:ring-2 focus-visible:ring-post0-ink [&_svg]:w-[16px] [&_svg]:h-[16px]"
      >
        <span className="w-[18px] h-[18px] shrink-0 flex items-center justify-center">
          <LogoutIcon />
        </span>
        {t('logout', 'Log out')}
      </button>
    </>
  );
};

// Closes on Escape while open
const useEscape = (open: boolean, setOpen: (open: boolean) => void) => {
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
  }, [open, setOpen]);
};

const Me: FC = () => {
  const user = useUser();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  const pathname = usePathname();
  const name = user?.name || user?.email || '';

  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEscape(open, setOpen);

  return (
    <div ref={ref} className="relative pt-[8px] border-t border-post0-line shrink-0">
      {open && (
        <div
          role="menu"
          className="absolute z-[20] bottom-[calc(100%+4px)] start-0 end-0 bg-white border border-post0-line rounded-[12px] p-[4px] flex flex-col shadow-[0_8px_24px_rgba(36,43,46,0.12)]"
        >
          <AccountMenu onClose={() => setOpen(false)} />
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

// What the + button starts, taken from the pages that are visible
const AddRows: FC<{ places: Place[]; onClose: () => void }> = ({
  places,
  onClose,
}) => (
  <>
    {places
      .flatMap((place) => place.items)
      .map(
        (item) =>
          item.add && (
            <Link
              key={item.path}
              href={item.add.path}
              role="menuitem"
              onClick={onClose}
              className="flex items-center gap-[10px] px-[10px] h-[36px] shrink-0 rounded-[8px] text-[14px] hover:bg-post0-hover outline-none focus-visible:ring-2 focus-visible:ring-post0-ink [&_svg]:w-[16px] [&_svg]:h-[16px]"
            >
              <span className="w-[18px] h-[18px] shrink-0 flex items-center justify-center text-post0-muted">
                {item.icon}
              </span>
              {item.add.name}
            </Link>
          )
      )}
  </>
);

// The sidebar's + New button, on every page
const AddMenu: FC<{ places: Place[] }> = ({ places }) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  useEscape(open, setOpen);

  return (
    <div ref={ref} className="relative flex-1 min-w-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={clsx(
          'flex w-full h-[40px] px-[16px] text-[14px] gap-[6px]',
          pillPrimaryClassName
        )}
      >
        <Plus size={16} aria-hidden />
        {t('new', 'New')}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute z-[20] top-[calc(100%+4px)] start-0 w-[238px] bg-white border border-post0-line rounded-[12px] p-[4px] flex flex-col shadow-[0_8px_24px_rgba(36,43,46,0.12)]"
        >
          <AddRows places={places} onClose={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
};

// A menu that slides up from the bottom of a phone
const PhoneSheet: FC<{ onClose: () => void; children: ReactNode }> = ({
  onClose,
  children,
}) => (
  <>
    <div
      className="hidden mobile:block fixed inset-0 z-[160] bg-newBackdrop opacity-40"
      onClick={onClose}
    />
    <div
      role="menu"
      className="hidden mobile:flex fixed inset-x-0 bottom-0 z-[161] flex-col bg-white rounded-t-[20px] px-[12px] pt-[8px] pb-[calc(16px+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(36,43,46,0.12)] animate-sheetUp [&_a]:h-[44px] [&_button]:h-[44px] [&_a]:text-[15px] [&_button]:text-[15px]"
    >
      <div className="self-center w-[36px] h-[5px] mb-[10px] rounded-full bg-post0-line" />
      {children}
    </div>
  </>
);

const tabClassName = (active: boolean) =>
  clsx(
    'flex-1 min-w-0 h-[52px] flex flex-col items-center justify-center gap-[3px] text-[10.5px] leading-none outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-post0-ink',
    '[&_svg]:w-[22px] [&_svg]:h-[22px]',
    active ? 'text-post0-ink font-[600]' : 'text-post0-muted'
  );

// Phones get a tab bar at the bottom instead of the sidebar: Posts, Ideas,
// Grow and Account, the same four as the iPhone app. Account opens a sheet
// with the rest (Channels, Billing, Settings, Log out), and the round +
// button above the bar starts something new.
const TabBar: FC<{
  places: Place[];
  account: NavItem[];
  current?: string;
}> = ({ places, account, current }) => {
  const t = useT();
  const pathname = usePathname();
  const [open, setOpen] = useState<'account' | 'add' | null>(null);
  const close = () => setOpen(null);
  const place = places.find(({ items }) =>
    items.some((item) => item.path === current)
  );
  const accountActive =
    pathname === '/profile' || account.some((item) => item.path === current);

  useEffect(() => {
    setOpen(null);
  }, [pathname]);
  useEscape(!!open, close);

  return (
    <>
      {open === 'account' && (
        <PhoneSheet onClose={close}>
          <AccountMenu
            onClose={close}
            rows={
              <>
                <NavRows
                  items={account.filter((item) => item.path === '/channels')}
                  current={current}
                />
                <BillingShortcut onClick={close} />
                <NavRows
                  items={account.filter((item) => item.path !== '/channels')}
                  current={current}
                />
              </>
            }
          />
        </PhoneSheet>
      )}
      {open === 'add' && (
        <PhoneSheet onClose={close}>
          <AddRows places={places} onClose={close} />
        </PhoneSheet>
      )}
      {place && (
        <button
          type="button"
          aria-label={t('new', 'New')}
          aria-haspopup="menu"
          aria-expanded={open === 'add'}
          onClick={() => setOpen('add')}
          className="blurMe hidden mobile:grid place-items-center fixed end-[16px] bottom-[calc(68px+env(safe-area-inset-bottom))] z-[130] w-[56px] h-[56px] rounded-full bg-post0-ink text-white shadow-[0_4px_12px_rgba(36,43,46,0.24)] outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-post0-ink"
        >
          <Plus size={24} aria-hidden />
        </button>
      )}
      <nav className="blurMe hidden mobile:flex fixed inset-x-0 bottom-0 z-[150] bg-post0-canvas border-t border-post0-hair pb-[env(safe-area-inset-bottom)]">
        {places.map((item) => (
          <Link
            key={item.id}
            href={item.items[0].path}
            className={tabClassName(item === place)}
            aria-current={item === place ? 'page' : undefined}
          >
            {item.icon}
            <span className="max-w-full truncate px-[2px]">{item.name}</span>
          </Link>
        ))}
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open === 'account'}
          onClick={() => setOpen(open === 'account' ? null : 'account')}
          className={tabClassName(accountActive || open === 'account')}
        >
          <User aria-hidden />
          <span>{t('account', 'Account')}</span>
        </button>
      </nav>
    </>
  );
};

// On phones, the pages of the open place as a row under the title. A place
// with one page needs none. Underlined, because pages such as SEO and
// Inspiration have pills of their own just below.
const PlacePages: FC<{ items: NavItem[]; current?: string }> = ({
  items,
  current,
}) => (
  <div className="blurMe hidden mobile:flex shrink-0 gap-[24px] mx-[16px] mb-[14px] border-b border-post0-hair overflow-x-auto [scrollbar-width:none]">
    {items.map((item) => (
      <Link
        key={item.path}
        href={item.path}
        aria-current={item.path === current ? 'page' : undefined}
        className={clsx(
          'shrink-0 flex items-center h-[44px] border-b-2 text-[15px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-post0-ink',
          item.path === current
            ? 'border-post0-ink text-post0-ink font-[600]'
            : 'border-transparent text-post0-muted'
        )}
      >
        {item.name}
      </Link>
    ))}
  </div>
);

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
  const places = usePlaces();
  const current = useCurrentPath();
  const { primary, secondary } = useVisibleMenu();
  const showPlan = useBillingShortcutVisible();
  const links = secondary.filter(item => !showPlan || item.path !== '/billing');
  const account = [...primary.filter((item) => !item.place), ...links];
  const place = places.find(({ items }) =>
    items.some((item) => item.path === current)
  );
  const t = useT();

  return (
    <div className="flex-1 flex bg-post0-canvas text-post0-ink">
      <aside className="blurMe sticky top-0 h-screen w-[264px] shrink-0 flex flex-col gap-[2px] px-[12px] py-[18px] border-e border-post0-hair overflow-y-auto mobile:hidden">
        <div className="px-[8px] pt-[4px] pb-[16px]">
          <Link href="/launches" className="block w-fit">
            <Brand name={CUSTOMER_BRAND_NAME} />
          </Link>
        </div>
        {places.length > 0 && (
          <div className="shrink-0 flex gap-[8px]">
            <AddMenu places={places} />
            {/* the calendar's other ways to add, such as Bulk */}
            <div id="app-shell-compose" className="flex gap-[8px] empty:hidden" />
          </div>
        )}
        {places.map((item) => (
          <Fragment key={item.id}>
            <SectionLabel className="shrink-0 px-[10px] pt-[14px] pb-[4px]">
              {item.name}
            </SectionLabel>
            <NavRows items={item.items} current={current} />
          </Fragment>
        ))}
        <div
          id="app-shell-nav"
          className="flex flex-col min-h-[150px] flex-1 empty:hidden"
        />
        <div className="mt-auto pt-[12px] shrink-0">
          <NavRows items={account.filter((item) => item.path === '/channels')} current={current} />
          <BillingShortcut />
          <NavRows items={links.filter(item => item.path !== '/settings')} current={current} />
          <ListRow icon={<SettingsIcon />} label={t('settings', 'Settings')} href="/settings" active={current === '/settings'} />
        </div>
        <Me />
      </aside>
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="blurMe relative h-[60px] shrink-0 flex items-center gap-[10px] px-[28px] mobile:px-[16px]">
          <div className="flex-1 min-w-0 truncate text-[20px] font-[700] tracking-[-0.02em]">
            {title}
          </div>
          <div className="flex items-center gap-[8px]">
            <Utility>{utilities.organization}</Utility>
            <Utility>{utilities.invoices}</Utility>
            <Utility>{utilities.feedback}</Utility>
            <Utility>{utilities.notifications}</Utility>
          </div>
        </header>
        {!!place && place.items.length > 1 && (
          <PlacePages items={place.items} current={current} />
        )}
        <div
          className={clsx(
            'post0-page blurMe flex flex-1 min-w-0 gap-[16px] px-[28px] pb-[24px] mobile:px-[12px] mobile:flex-col',
            // room for the tab bar, and for the + button where there is one
            place
              ? 'mobile:pb-[calc(140px+env(safe-area-inset-bottom))]'
              : 'mobile:pb-[calc(76px+env(safe-area-inset-bottom))]'
          )}
        >
          {children}
        </div>
      </div>
      <TabBar places={places} account={account} current={current} />
    </div>
  );
};

// The shell before the user has loaded: the sidebar and header as blocks, so
// the page doesn't start as a blank canvas.
export const AppShellSkeleton: FC = () => (
  <div
    className="flex-1 flex bg-post0-canvas"
    aria-busy="true"
    aria-live="polite"
  >
    <aside className="sticky top-0 h-screen w-[264px] shrink-0 flex flex-col gap-[10px] px-[12px] py-[18px] border-e border-post0-hair mobile:hidden">
      <div className="px-[8px] pt-[4px] pb-[16px]">
        <Skeleton className="h-[22px] w-[96px]" />
      </div>
      <Skeleton className="h-[40px] rounded-full" />
      <div className="flex flex-col gap-[10px] pt-[8px]">
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} className="h-[28px]" />
        ))}
      </div>
    </aside>
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="h-[60px] shrink-0 flex items-center px-[28px] mobile:px-[16px]">
        <Skeleton className="h-[24px] w-[120px]" />
      </header>
      <div className="flex flex-1 flex-col gap-[16px] px-[28px] pb-[24px] mobile:px-[12px]">
        <Skeleton className="h-[34px] w-[260px] max-w-full rounded-full" />
        <Skeleton className="flex-1 min-h-[240px] rounded-[12px] mobile:hidden" />
        <div className="hidden mobile:flex flex-col gap-[12px]">
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-[104px] rounded-[12px]" />
          ))}
        </div>
      </div>
    </div>
  </div>
);
