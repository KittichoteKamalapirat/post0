'use client';

import { FC } from 'react';
import clsx from 'clsx';

// Platforms whose brand guidelines require their official icon, shown
// unaltered: no crop, border, tint or fade, and never shorter than the
// minimum height. Every other platform uses its square tile from
// /icons/platforms/<identifier>.png.
const officialIcons: Record<
  string,
  { src: string; minHeight: number; aspectRatio: number }
> = {
  youtube: {
    src: '/icons/platforms/youtube.svg',
    minHeight: 20,
    aspectRatio: 45 / 32,
  },
};

export const PlatformIcon: FC<{
  identifier: string;
  // the square tile's size in px
  size: number;
  // positioning, applied to every icon
  className?: string;
  // rounding and borders, applied to square tiles only
  tileClassName?: string;
}> = ({ identifier, size, className, tileClassName }) => {
  const official = officialIcons[identifier];
  if (official) {
    return (
      <img
        src={official.src}
        alt={identifier}
        className={clsx(className, 'w-auto max-w-none')}
        // fits the tile's box, but never below the minimum height
        style={{
          height: Math.max(size / official.aspectRatio, official.minHeight),
        }}
      />
    );
  }

  return (
    <img
      src={`/icons/platforms/${identifier}.png`}
      alt={identifier}
      className={clsx(className, tileClassName)}
      width={size}
      height={size}
    />
  );
};
