import { FC } from 'react';

// The quiet chevron that stands in for a native select's arrow. It sits on the
// end side of a relative wrapper and ignores the pointer, so the select under
// it still opens. Used by Select and by the pill selects of the calendar.
export const SelectChevron: FC = () => (
  <svg
    viewBox="0 0 12 12"
    fill="none"
    aria-hidden="true"
    className="pointer-events-none absolute end-[14px] top-1/2 -translate-y-1/2 w-[12px] h-[12px] text-post0-muted"
  >
    <path
      d="M3 4.5l3 3 3-3"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
