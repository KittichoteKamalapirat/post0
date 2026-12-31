import { FC, Fragment, ReactNode } from 'react';
import clsx from 'clsx';
import { SCORE_BANDS } from '@post0/helpers/utils/score.bands';

// The pieces of a result screen: one sentence, one or two big numbers, one card
// with what to do, and the rest folded away. No hooks, so server components can
// use them too.

// The color never stands alone, the number says the same
export const scoreBand = (score: number) =>
  score >= SCORE_BANDS.good
    ? { name: 'Good', className: 'text-post0-score-good' }
    : score >= SCORE_BANDS.fair
    ? { name: 'Fair', className: 'text-post0-score-fair' }
    : score >= SCORE_BANDS.weak
    ? { name: 'Weak', className: 'text-post0-score-weak' }
    : { name: 'Poor', className: 'text-post0-score-poor' };

export const resultCardClassName =
  'rounded-[24px] border border-post0-line bg-white p-[20px] sm:px-[32px] sm:py-[28px]';
export const resultCardTitleClassName =
  'text-[20px] font-[700] tracking-[-0.01em]';

// The one sentence that says it all
export const ResultHeadline: FC<{ children: ReactNode }> = ({ children }) => (
  <h2 className="mx-auto max-w-[600px] text-center text-[24px] leading-[1.18] font-[700] tracking-[-0.02em] [overflow-wrap:anywhere] [text-wrap:balance] sm:text-[30px]">
    {children}
  </h2>
);

// A name in a sentence has the color of its number. The text has the key where
// the name goes, so that a translation can put it anywhere
export const Named: FC<{
  text: string;
  names: Record<string, { name: string; className: string }>;
}> = ({ text, names }) => (
  <>
    {text.split(/(\[\w+\])/).map((part, index) => {
      const named = names[part.slice(1, -1)];
      return named && part.startsWith('[') ? (
        <span key={index} className={named.className}>
          {named.name}
        </span>
      ) : (
        <Fragment key={index}>{part}</Fragment>
      );
    })}
  </>
);

export const BigNumbers: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="flex items-center justify-center gap-[16px] sm:gap-[44px]">
    {children}
  </div>
);

export const BigNumber: FC<{
  value: ReactNode;
  label: ReactNode;
  // the color of the number, and its size where the number is long
  className: string;
  size?: string;
}> = ({
  value,
  label,
  className,
  size = 'text-[clamp(60px,18vw,76px)] sm:text-[116px]',
}) => (
  <p className="min-w-0 flex flex-col items-center gap-[16px] text-center">
    <span
      className={clsx(
        'font-[700] leading-[0.85] tracking-[-0.05em] tabular-nums',
        className,
        size
      )}
    >
      {value}
    </span>
    <span className="text-[16px] leading-[1.35] font-[600] [overflow-wrap:anywhere]">
      {label}
    </span>
  </p>
);

// From the number now to the number it can be
export const NumberArrow: FC<{ className?: string }> = ({
  className = 'mb-[36px] w-[28px] sm:w-[52px]',
}) => (
  <svg
    viewBox="0 0 48 24"
    fill="none"
    aria-hidden="true"
    className={clsx('shrink-0 text-post0-muted', className)}
  >
    <path
      d="M2 12h43M36 3l9 9-9 9"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const ResultCard: FC<{ title: ReactNode; children: ReactNode }> = ({
  title,
  children,
}) => (
  <section className={resultCardClassName}>
    <h3 className={resultCardTitleClassName}>{title}</h3>
    {children}
  </section>
);

// The rows of a result card, with a line above each
export const resultRowsClassName =
  'mt-[14px] divide-y divide-post0-hair border-t border-post0-hair';

export const Chevron: FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 12 12"
    fill="none"
    aria-hidden="true"
    className={clsx(
      'h-[12px] w-[12px] shrink-0 text-post0-muted transition-transform motion-reduce:transition-none',
      className
    )}
  >
    <path
      d="m2.5 4.5 3.5 3.5 3.5-3.5"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// What most people do not need: one line until it is opened
export const Folds: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="divide-y divide-post0-hair border-y border-post0-hair">
    {children}
  </div>
);

export const Fold: FC<{
  title: ReactNode;
  // what is inside, in a word or a count
  aside?: ReactNode;
  open?: boolean;
  onToggle?: (open: boolean) => void;
  children: ReactNode;
}> = ({ title, aside, open, onToggle, children }) => (
  <details
    className="group/fold"
    open={open}
    onToggle={(event) => onToggle?.(event.currentTarget.open)}
  >
    <summary className="flex min-h-[54px] cursor-pointer list-none items-center gap-[12px] rounded-[8px] px-[4px] py-[10px] outline-none focus-visible:ring-2 focus-visible:ring-post0-ink [&::-webkit-details-marker]:hidden">
      <span className="min-w-0 flex-1 text-[16px] font-[600] [overflow-wrap:anywhere]">
        {title}
      </span>
      {aside !== undefined && (
        <span className="shrink-0 text-[15px] tabular-nums text-post0-muted">
          {aside}
        </span>
      )}
      <Chevron className="group-open/fold:rotate-180" />
    </summary>
    <div className="px-[4px] pb-[20px]">{children}</div>
  </details>
);

// The words under "How this works"
export const foldTextClassName =
  'flex flex-col gap-[10px] text-[14px] leading-[1.55] text-post0-muted';
