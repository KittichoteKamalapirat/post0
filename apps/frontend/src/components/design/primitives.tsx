import {
  ButtonHTMLAttributes,
  FC,
  ReactNode,
  SelectHTMLAttributes,
} from 'react';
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
  // Mixed case on purpose: uppercase with wide tracking turned "Post0" into
  // "POSTO", where the zero reads as the letter O.
  <div className="flex items-center gap-[8px] text-[16px] font-[700] tracking-[-0.01em] text-post0-ink">
    <img src="/logo.svg" alt="" className="w-[24px] h-[24px] dark:hidden" />
    <img
      src="/logo-white.svg"
      alt=""
      className="hidden w-[24px] h-[24px] dark:block"
    />
    {name}
  </div>
);

const rowClassName = (active: boolean) =>
  clsx(
    'w-full h-[32px] shrink-0 flex items-center gap-[10px] px-[10px] rounded-[8px] text-[14px] text-start text-post0-ink outline-none transition-colors focus-visible:ring-2 focus-visible:ring-post0-ink',
    '[&_svg]:w-[16px] [&_svg]:h-[16px] [&_svg]:shrink-0',
    active ? 'bg-post0-fill-strong font-[600]' : 'hover:bg-post0-hover'
  );

// One sidebar row: an icon, a label and an optional count on the end.
export const ListRow: FC<{
  icon?: ReactNode;
  label: ReactNode;
  count?: number;
  active?: boolean;
  href?: string;
  external?: boolean;
  onClick?: () => void;
}> = ({ icon, label, count, active = false, href, external, onClick }) => {
  const content = (
    <>
      {!!icon && (
        <span className="w-[18px] h-[18px] shrink-0 flex items-center justify-center text-post0-muted">
          {icon}
        </span>
      )}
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
  <svg
    width="12"
    height="12"
    viewBox="0 0 12 12"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M1.5 1.5 10.5 10.5M10.5 1.5 1.5 10.5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

// The pill every page-level button shares (sign in, 404, authorize, New post,
// Add channel): shape, colour and focus ring. The caller adds the display
// (flex or inline-flex), height, padding and text size. Primary is the one
// black pill of a screen; outline is for everything else.
const pillClassName =
  'items-center justify-center rounded-full font-[600] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-post0-ink focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed';
export const pillPrimaryClassName = `${pillClassName} bg-post0-ink text-white hover:opacity-90`;
export const pillOutlineClassName = `${pillClassName} border border-post0-line bg-white text-post0-ink hover:bg-post0-hover`;

// A paused or disconnected channel fades its avatar and name; the platform
// icon never fades. Spread the result into the className of those two only.
export const channelDimClass = (integration: {
  disabled?: boolean | null;
  refreshNeeded?: boolean | null;
  inBetweenSteps?: boolean | null;
}) =>
  (integration.disabled ||
    integration.refreshNeeded ||
    integration.inBetweenSteps) &&
  'opacity-50';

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
      'shrink-0 w-[32px] h-[32px] mobile:w-[40px] mobile:h-[40px] rounded-full bg-white border border-post0-line text-post0-ink flex items-center justify-center outline-none transition-colors hover:bg-post0-hover focus-visible:ring-2 focus-visible:ring-post0-ink disabled:opacity-40 disabled:cursor-not-allowed',
      className
    )}
  >
    {children}
  </button>
);

// The white hairline card that holds settings rows.
export const SettingsCard: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="bg-white border border-post0-line rounded-[12px] divide-y divide-post0-hair">
    {children}
  </div>
);

// A titled group of settings rows on a white card, as on the Channels page.
export const SettingsSection: FC<{
  title: ReactNode;
  children: ReactNode;
}> = ({ title, children }) => (
  <section className="flex flex-col gap-[10px]">
    <SectionLabel className="px-[4px]">{title}</SectionLabel>
    <SettingsCard>{children}</SettingsCard>
  </section>
);

// The heading of a settings tab that is a list: the tab's name, what it is
// for, an optional count and the one action (add) on the end.
export const SettingsHeader: FC<{
  title?: ReactNode;
  description?: ReactNode;
  count?: ReactNode;
  action?: ReactNode;
}> = ({ title, description, count, action }) => (
  <div className="flex items-start gap-[16px] mobile:flex-col mobile:gap-[12px]">
    <div className="flex-1 min-w-0 flex flex-col gap-[4px]">
      {!!title && (
        <div className="flex items-center gap-[8px]">
          <h2 className="text-[18px] leading-[1.3] font-[600] tracking-[-0.01em] text-post0-ink">
            {title}
          </h2>
          {count !== undefined && (
            <span className="h-[20px] px-[8px] rounded-full bg-post0-fill text-[12px] leading-[20px] text-post0-muted tabular-nums">
              {count}
            </span>
          )}
        </div>
      )}
      {!!description && (
        <p className="text-[14px] leading-[1.45] text-post0-muted">
          {description}
        </p>
      )}
    </div>
    {!!action && <div className="shrink-0">{action}</div>}
  </div>
);

// What a settings list shows before anything was added: one muted line.
export const SettingsEmpty: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="bg-white border border-post0-line rounded-[12px] px-[18px] py-[28px] text-center text-[14px] text-post0-muted">
    {children}
  </div>
);

// A small outline pill on the end of a settings row (Edit, Delete).
export const RowButton: FC<ButtonHTMLAttributes<HTMLButtonElement>> = ({
  className,
  type = 'button',
  ...rest
}) => (
  <button
    type={type}
    className={clsx(
      'shrink-0 h-[34px] px-[14px] rounded-full border border-post0-line bg-white text-[13px] font-[600] text-post0-ink outline-none transition-colors hover:bg-post0-hover focus-visible:ring-2 focus-visible:ring-post0-ink disabled:opacity-50 disabled:cursor-not-allowed mobile:h-[40px]',
      className
    )}
    {...rest}
  />
);

// The footer of a modal: Cancel, then the one primary pill, on the end.
export const ModalActions: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="flex justify-end gap-[12px] mt-[24px] mobile:flex-col-reverse">
    {children}
  </div>
);

// A multi-line field styled like the inputs: white, hairline border.
export const fieldTextareaClassName =
  '!min-h-[140px] !max-h-80 p-[12px] overflow-x-hidden outline-none bg-white text-post0-ink text-[14px] border border-post0-line rounded-[8px]';

// One setting: its name and an optional hint on the start side, the control
// on the end. On phones a wide control drops below the text.
export const SettingsRow: FC<{
  label: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  stack?: boolean;
}> = ({ label, description, children, stack }) => (
  <div
    className={clsx(
      'min-h-[56px] px-[18px] py-[12px] flex items-center gap-[16px] text-post0-ink',
      stack && 'mobile:flex-col mobile:items-stretch mobile:gap-[10px]'
    )}
  >
    <div className="flex-1 min-w-0">
      <div className="text-[14px] font-[500]">{label}</div>
      {!!description && (
        <div className="text-[12.5px] text-post0-muted leading-[1.4]">
          {description}
        </div>
      )}
    </div>
    {children}
  </div>
);

// The native select inside a settings row: a quiet field with a chevron.
// className sizes the wrapper; the other props go to the <select>.
export const SettingsSelect: FC<
  SelectHTMLAttributes<HTMLSelectElement> & { label: string }
> = ({ label, className, ...rest }) => (
  <span
    className={clsx('relative shrink-0 w-[240px] mobile:w-full', className)}
  >
    <select
      aria-label={label}
      className="w-full h-[36px] ps-[12px] pe-[32px] rounded-[10px] bg-post0-canvas border border-post0-line text-[14px] text-post0-ink outline-none appearance-none cursor-pointer focus-visible:ring-2 focus-visible:ring-post0-ink"
      {...rest}
    />
    <svg
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute end-[12px] top-1/2 -translate-y-1/2 w-[12px] h-[12px] text-post0-muted"
    >
      <path
        d="M3 4.5l3 3 3-3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  </span>
);

// An on/off switch (channels, settings).
export const Switch: FC<{
  on: boolean;
  label: string;
  disabled?: boolean;
  onChange: () => void;
}> = ({ on, label, disabled, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    disabled={disabled}
    onClick={onChange}
    className={clsx(
      // the invisible ::after gives phones a 40px tap target
      'relative w-[36px] h-[22px] shrink-0 rounded-full p-[2px] flex transition-colors disabled:opacity-40 disabled:cursor-not-allowed mobile:after:content-[""] mobile:after:absolute mobile:after:-inset-[9px]',
      on ? 'bg-post0-ink justify-end' : 'bg-post0-fill-strong justify-start'
    )}
  >
    <span className="w-[18px] h-[18px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.2)]" />
  </button>
);

// A pulsing block that stands in for content while it loads. It rounds at 8px
// unless the className brings its own radius.
export const Skeleton: FC<{ className?: string }> = ({ className }) => (
  <div
    aria-hidden="true"
    className={clsx(
      'bg-post0-fill-strong animate-pulse',
      !className?.includes('rounded') && 'rounded-[8px]',
      className
    )}
  />
);
