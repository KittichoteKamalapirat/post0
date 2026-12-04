'use client';

import { FC, forwardRef, useCallback, useState } from 'react';
import clsx from 'clsx';
import { useFormContext, useWatch } from 'react-hook-form';
export const Checkbox = forwardRef<
  null,
  {
    checked?: boolean;
    disableForm?: boolean;
    disabled?: boolean;
    name?: string;
    className?: string;
    label?: string;
    onChange?: (event: {
      target: {
        name?: string;
        value: boolean;
      };
    }) => void;
  }
>((props, ref: any) => {
  const { checked, className, label, disableForm, disabled } = props;
  const form = useFormContext();
  const register = disableForm ? {} : form.register(props.name!);
  const watch = disableForm ? false : form.watch(props.name!);
  const val = watch || checked;

  const changeStatus = useCallback(() => {
    if (disabled) {
      return;
    }
    props?.onChange?.({
      target: {
        name: props.name!,
        value: !val,
      },
    });
    if (!disableForm) {
      // @ts-ignore
      register?.onChange?.({
        target: {
          name: props.name!,
          value: !val,
        },
      });
    }
  }, [val, disabled]);
  return (
    <div
      role="checkbox"
      aria-checked={!!val}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : 0}
      onClick={changeStatus}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          changeStatus();
        }
      }}
      className={clsx(
        'group flex items-center gap-[10px] text-[14px] select-none outline-none',
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      )}
    >
      <div
        ref={ref}
        {...(disableForm ? {} : form.register(props.name!))}
        className={clsx(
          'rounded-[6px] shrink-0 w-[20px] h-[20px] justify-center items-center flex border transition-colors group-focus-visible:ring-2 group-focus-visible:ring-post0-ink group-focus-visible:ring-offset-2',
          val
            ? 'bg-post0-ink border-post0-ink text-white'
            : 'bg-white border-post0-hair-strong',
          className
        )}
      >
        {val && (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        )}
      </div>
      {!!label && <div>{label}</div>}
    </div>
  );
});
