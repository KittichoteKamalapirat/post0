import { FC, ReactNode } from 'react';
import clsx from 'clsx';

// Building blocks of the iOS app's Post0Design, shared by the design
// components. No hooks, so server components (the auth shell) can use them too.

export const Eyebrow: FC<{ children: ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <div
    className={clsx(
      'text-[12px] font-[700] uppercase tracking-[0.22em] text-[var(--post0-ink)]',
      className
    )}
  >
    {children}
  </div>
);

export const Headline: FC<{ children: ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <h1
    className={clsx(
      'text-[34px] leading-[1.08] font-[800] tracking-[-0.03em] text-[var(--post0-ink)] text-balance',
      className
    )}
  >
    {children}
  </h1>
);

export const Lede: FC<{ children: ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <p
    className={clsx(
      'text-[16px] leading-[1.45] text-[var(--post0-muted)]',
      className
    )}
  >
    {children}
  </p>
);

export const GroupedCard: FC<{ children: ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <div
    className={clsx(
      'bg-white rounded-[20px] border border-[var(--post0-hair)] overflow-hidden',
      className
    )}
  >
    {children}
  </div>
);

export const Hairline: FC<{ inset?: number }> = ({ inset = 16 }) => (
  <div
    aria-hidden="true"
    className="h-px bg-[var(--post0-hair)]"
    style={{ marginInlineStart: inset }}
  />
);

export const Chevron: FC<{ className?: string }> = ({ className }) => (
  <svg
    width="8"
    height="14"
    viewBox="0 0 8 14"
    fill="none"
    aria-hidden="true"
    className={clsx('rtl:rotate-180', className)}
  >
    <path
      d="M1.25 1.25 6.75 7l-5.5 5.75"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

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

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  ariaLabel?: string;
}

// The iOS segmented control: a fill track with the chosen segment raised.
export const Segmented = <T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) => (
  <div
    role="group"
    aria-label={label}
    className={clsx(
      'flex p-[3px] rounded-full bg-[var(--post0-fill)] text-[14px] font-[600] select-none',
      className
    )}
  >
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        aria-label={option.ariaLabel}
        aria-pressed={option.value === value}
        onClick={() => onChange(option.value)}
        className={clsx(
          'h-[30px] min-w-[36px] px-[14px] rounded-full flex items-center justify-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--post0-ink)]',
          option.value === value
            ? 'bg-white text-[var(--post0-ink)] shadow-[0_1px_2px_rgba(36,43,46,0.08),0_0_0_0.5px_rgba(36,43,46,0.06)]'
            : 'text-[var(--post0-muted)] hover:text-[var(--post0-ink)]'
        )}
      >
        {option.label}
      </button>
    ))}
  </div>
);

// A quiet round icon button on the fill colour (calendar arrows, close).
export const RoundButton: FC<{
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}> = ({ label, onClick, disabled, children }) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    disabled={disabled}
    className="shrink-0 w-[36px] h-[36px] rounded-full bg-[var(--post0-fill)] text-[var(--post0-ink)] flex items-center justify-center outline-none transition-colors hover:bg-[var(--post0-fill-strong)] focus-visible:ring-2 focus-visible:ring-[var(--post0-ink)] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-[var(--post0-fill)]"
  >
    {children}
  </button>
);

export const platformIcon = (identifier: string) =>
  identifier === 'youtube'
    ? '/icons/platforms/youtube.svg'
    : `/icons/platforms/${identifier}.png`;
