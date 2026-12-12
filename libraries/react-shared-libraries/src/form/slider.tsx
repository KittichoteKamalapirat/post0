'use client';

import { FC, useCallback } from 'react';
import clsx from 'clsx';
export const Slider: FC<{
  value: 'on' | 'off';
  onChange: (value: 'on' | 'off') => void;
}> = (props) => {
  const { value, onChange } = props;
  const change = useCallback(() => {
    onChange(value === 'on' ? 'off' : 'on');
  }, [value]);
  return (
    <div
      role="switch"
      aria-checked={value === 'on'}
      className={clsx(
        'shrink-0 w-[36px] h-[22px] p-[2px] rounded-full cursor-pointer transition-colors',
        value === 'on' ? 'bg-post0-ink' : 'bg-post0-fill-strong'
      )}
      onClick={change}
    >
      <div className="w-full h-full relative">
        <div
          className={clsx(
            'absolute top-0 w-[18px] h-[18px] bg-white rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.2)] transition-all',
            value === 'on' ? 'left-[100%] -translate-x-[100%]' : 'left-0'
          )}
        />
      </div>
    </div>
  );
};
