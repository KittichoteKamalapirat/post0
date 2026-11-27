'use client';

import { FC } from 'react';
import clsx from 'clsx';

// Platforms whose brand guidelines require their official icon, shown
// unaltered: no crop, border, tint or fade, and never shorter than the
// minimum height. Every other platform uses its square tile from
// /icons/platforms/<identifier>.png.
//
// YouTube: required by the YouTube API Services branding rules (III.F.2a,
// "never smaller than 20dp"). Google flagged Post0 for this in its Nov 2026
// API audit, and breaking it can cost us YouTube API access. Do not lower
// minHeight, swap the svg, or render the YouTube icon any other way. If it
// looks too big next to an avatar, make the avatar bigger instead.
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
