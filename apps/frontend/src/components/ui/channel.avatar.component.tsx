'use client';

import { FC } from 'react';
import clsx from 'clsx';
import ImageWithFallback from '@post0/react/helpers/image.with.fallback';
import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import type { Integrations } from '@post0/frontend/components/launches/calendar.context';

// A channel's profile picture in a ring, with its platform icon on the
// corner. Wrap it in the control that picks the channel; `on` shows the pick and
// `className` goes on the picture only, never on the platform icon.
export const ChannelAvatar: FC<{
  integration: Pick<Integrations, 'name' | 'picture' | 'identifier'>;
  on: boolean;
  className?: string;
}> = ({ integration, on, className }) => (
  <div
    className={clsx(
      'relative w-[52px] h-[52px] rounded-full flex items-center justify-center bg-post0-fill transition-all',
      on && 'shadow-[0_0_0_2px_var(--post0-ink)]'
    )}
  >
    {/* an unpicked channel greys its avatar only: the platform icon keeps its
        brand colours */}
    <ImageWithFallback
      fallbackSrc="/no-picture.jpg"
      src={integration.picture || '/no-picture.jpg'}
      className={clsx(
        'rounded-full w-[44px] h-[44px] object-cover transition-all',
        !on && 'grayscale opacity-[0.55]',
        className
      )}
      alt={integration.name}
      width={44}
      height={44}
    />
    <PlatformIcon
      identifier={integration.identifier}
      size={20}
      className="absolute z-10 -bottom-[4px] -end-[8px]"
      tileClassName="border border-fifth"
    />
  </div>
);
