'use client';

import { FC } from 'react';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';

type CreationMethod = 'UNKNOWN' | 'WEB' | 'API' | 'MCP' | 'AUTOPOST' | 'CLI';

interface Props {
  creationMethod?: CreationMethod | string | null;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
  ringColor?: string;
}

type Translate = ReturnType<typeof useT>;

const tooltipFor = (m: string, t: Translate) =>
  m === 'AUTOPOST'
    ? t('creation_method_autopost_tooltip', 'Auto-posted by system')
    : t('creation_method_via_tooltip', 'Created via {{method}}', { method: m });

// a post made in the app is the default, only the other ways are worth a label
const labelFor = (m: string, size: 'xs' | 'sm' | 'md', t: Translate) =>
  size === 'xs'
    ? m
    : m === 'AUTOPOST'
    ? t('creation_method_autopost', 'Auto-posted')
    : t('creation_method_via', 'Via {{method}}', { method: m });

export const CreationMethodBadge: FC<Props> = ({
  creationMethod,
  size = 'xs',
  className,
  ringColor,
}) => {
  const t = useT();
  if (!creationMethod || creationMethod === 'UNKNOWN' || creationMethod === 'WEB')
    return null;

  const sizeClasses =
    size === 'xs'
      ? 'h-[12px] px-[4px] text-[7px] font-bold uppercase tracking-wide'
      : size === 'md'
      ? 'h-[24px] px-[10px] text-[12px] font-[500]'
      : 'h-[22px] px-[9px] text-[12px] font-[500]';

  return (
    <div
      className={clsx(
        'inline-flex items-center justify-center rounded-full border border-post0-line bg-post0-fill text-post0-muted leading-none cursor-default whitespace-nowrap',
        sizeClasses,
        className
      )}
      style={ringColor ? { boxShadow: `0 0 0 2px ${ringColor}` } : undefined}
      data-tooltip-id="tooltip"
      data-tooltip-content={tooltipFor(creationMethod, t)}
    >
      {labelFor(creationMethod, size, t)}
    </div>
  );
};
