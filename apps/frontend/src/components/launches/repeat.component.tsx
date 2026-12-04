'use client';

import { FC, useMemo, useState } from 'react';
import { Select } from '@post0/react/form/select';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useClickOutside } from '@mantine/hooks';
import { isUSCitizen } from '@post0/frontend/components/launches/helpers/isuscitizen.utils';
import clsx from 'clsx';
import { RepeatIcon, DropdownArrowIcon } from '@post0/frontend/components/ui/icons';
export const getRepeatList = (t: (key: string, fallback: string) => string) => [
  {
    value: 1,
    label: t('repeat_daily', 'Daily'),
  },
  {
    value: 2,
    label: t('repeat_every_2_days', 'Every 2 days'),
  },
  {
    value: 3,
    label: t('repeat_every_3_days', 'Every 3 days'),
  },
  {
    value: 4,
    label: t('repeat_every_4_days', 'Every 4 days'),
  },
  {
    value: 5,
    label: t('repeat_every_5_days', 'Every 5 days'),
  },
  {
    value: 6,
    label: t('repeat_every_6_days', 'Every 6 days'),
  },
  {
    value: 7,
    label: t('repeat_weekly', 'Weekly'),
  },
  {
    value: 14,
    label: t('repeat_every_2_weeks', 'Every 2 weeks'),
  },
  {
    value: 30,
    label: t('repeat_monthly', 'Monthly'),
  },
  {
    value: null,
    label: t('never', 'Never'),
  },
];

export const RepeatComponent: FC<{
  repeat: number | null;
  onChange: (newVal: number) => void;
  list?: boolean;
}> = (props) => {
  const { repeat } = props;
  const t = useT();
  const list = getRepeatList(t);
  const [isOpen, setIsOpen] = useState(false);

  const ref = useClickOutside(() => {
    if (!isOpen) {
      return;
    }
    setIsOpen(false);
  });

  const everyLabel = useMemo(() => {
    if (!repeat) {
      return '';
    }
    return list.find((p) => p.value === repeat)?.label;
  }, [repeat, list]);

  if (props.list) {
    // the radio list starts with "never", the dropdown ends with it
    const options = [
      ...list.filter((p) => !p.value),
      ...list.filter((p) => p.value),
    ];
    return (
      <div className="flex flex-col gap-[2px]">
        {options.map((p) => {
          const selected = p.value ? repeat === p.value : !repeat;
          return (
            <div
              onClick={() => props.onChange(Number(p.value))}
              key={p.label}
              className="min-h-[44px] px-[12px] flex items-center justify-between gap-[12px] cursor-pointer select-none rounded-[10px] hover:bg-post0-hover"
            >
              <div
                className={clsx(
                  'text-[14px]',
                  selected ? 'font-[600]' : 'font-[400]'
                )}
              >
                {p.label}
              </div>
              <div
                className={clsx(
                  'w-[20px] h-[20px] rounded-full border-[1.5px] flex justify-center items-center',
                  selected ? 'border-post0-ink' : 'border-post0-hair-strong'
                )}
              >
                {selected && (
                  <div className="w-[10px] h-[10px] rounded-full bg-post0-ink" />
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className={clsx(
        'border rounded-[8px] justify-center flex items-center relative h-[44px] text-[15px] font-[600] select-none',
        isOpen ? 'border-post0-ink' : 'border-newTextColor/10',
      )}
    >
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="px-[16px] justify-center flex gap-[8px] items-center h-full select-none flex-1"
      >
        <div className="cursor-pointer">
          <RepeatIcon />
        </div>
        <div className="cursor-pointer">
          {repeat
            ? `${t('repeat_post_every_label', 'Repeat Post Every')} ${everyLabel}`
            : t('repeat_post_every', 'Repeat Post Every...')}
        </div>
        <div className="cursor-pointer">
          <DropdownArrowIcon rotated={isOpen} />
        </div>
      </div>
      {isOpen && (
        <div className="z-[300] absolute start-0 bottom-[100%] w-[240px] bg-newBgColorInner p-[12px] menu-shadow -translate-y-[10px] flex flex-col">
          {list.map((p) => (
            <div
              onClick={() => {
                props.onChange(Number(p.value));
                setIsOpen(false);
              }}
              key={p.label}
              className="h-[40px] py-[8px] px-[20px] -mx-[12px] hover:bg-newBgColor"
            >
              {p.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
