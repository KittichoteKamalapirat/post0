import { FC } from 'react';
import clsx from 'clsx';
import type { LucideIcon } from 'lucide-react';

// A small switch between a few views of one page (calendar Day, Week, Month).
export const Segmented: FC<{
  value: string;
  options: { value: string; label: string; icon?: LucideIcon }[];
  onChange: (value: string) => void;
}> = ({ value, options, onChange }) => (
  <div className="h-[34px] mobile:h-[44px] p-[3px] mobile:p-[2px] rounded-full bg-post0-fill flex text-[13px] font-[500] mobile:flex-1 mobile:overflow-x-auto">
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        onClick={() => onChange(option.value)}
        aria-pressed={value === option.value}
        className={clsx(
          'flex items-center justify-center gap-[6px] px-[14px] rounded-full whitespace-nowrap transition-colors mobile:flex-1 mobile:px-[8px]',
          value === option.value
            ? 'bg-white text-post0-ink font-[600] shadow-[0_1px_2px_rgba(36,43,46,0.12)]'
            : 'text-post0-muted hover:text-post0-ink'
        )}
      >
        {option.icon && <option.icon size={16} aria-hidden="true" />}
        {option.label}
      </button>
    ))}
  </div>
);
