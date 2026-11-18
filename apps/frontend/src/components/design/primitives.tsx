import { FC, ReactNode } from 'react';
import clsx from 'clsx';
import Link from 'next/link';

// Building blocks shared by the Post0 web screens and the iOS app's
// Post0Design. No hooks, so server components can use them too.

export const SectionLabel: FC<{ children: ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <div
    className={clsx(
      'text-[11px] font-[600] uppercase tracking-[0.06em] text-post0-muted',
      className
    )}
  >
    {children}
  </div>
);

export const Brand: FC<{ name: string }> = ({ name }) => (
  <div className="flex items-center gap-[8px] text-[11px] font-[700] tracking-[0.14em] uppercase text-post0-ink">
    <img src="/logo.svg" alt="" className="w-[22px] h-[22px] dark:hidden" />
    <img src="/logo-white.svg" alt="" className="hidden w-[22px] h-[22px] dark:block" />
    {name}
  </div>
);

const rowClassName = (active: boolean) =>
  clsx(
    'w-full h-[32px] flex items-center gap-[10px] px-[10px] rounded-[8px] text-[14px] text-start text-post0-ink outline-none transition-colors focus-visible:ring-2 focus-visible:ring-post0-ink',
    '[&_svg]:w-[16px] [&_svg]:h-[16px] [&_svg]:shrink-0',
    active ? 'bg-post0-fill-strong font-[600]' : 'hover:bg-post0-hover'
  );

// One sidebar row: an icon, a label and an optional count on the end.
export const ListRow: FC<{
  icon: ReactNode;
  label: ReactNode;
  count?: number;
  active?: boolean;
  href?: string;
  external?: boolean;
  onClick?: () => void;
}> = ({ icon, label, count, active = false, href, external, onClick }) => {
  const content = (
    <>
      <span className="w-[18px] h-[18px] shrink-0 flex items-center justify-center text-post0-muted">
        {icon}
      </span>
      <span className="flex-1 min-w-0 truncate">{label}</span>
      {count !== undefined && (
        <span className="text-[12px] text-post0-muted tabular-nums">
          {count}
        </span>
      )}
    </>
  );
  if (href) {
    return (
      <Link
        href={href}
        prefetch={!external}
        className={rowClassName(active)}
        aria-current={active ? 'page' : undefined}
        {...(external && { target: '_blank', rel: 'noreferrer' })}
      >
        {content}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className={rowClassName(active)}
      aria-pressed={active}
    >
      {content}
    </button>
  );
};

export const CloseGlyph: FC = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
    <path
      d="M1.5 1.5 10.5 10.5M10.5 1.5 1.5 10.5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

// A quiet round icon button with a hairline border (calendar arrows, close).
export const RoundButton: FC<{
  label: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}> = ({ label, onClick, disabled, className, children }) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    disabled={disabled}
    className={clsx(
      'shrink-0 w-[32px] h-[32px] rounded-full bg-white border border-post0-line text-post0-ink flex items-center justify-center outline-none transition-colors hover:bg-post0-hover focus-visible:ring-2 focus-visible:ring-post0-ink disabled:opacity-40 disabled:cursor-not-allowed',
      className
    )}
  >
    {children}
  </button>
);
