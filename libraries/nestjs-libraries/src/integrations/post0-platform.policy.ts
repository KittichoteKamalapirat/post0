import { BadRequestException } from '@nestjs/common';

export const POST0_PLATFORM_IDENTIFIERS = [
  'instagram-standalone',
  'tiktok',
  'youtube',
  'facebook',
  'threads',
  'linkedin',
  'x',
  'pinterest',
] as const;

export type Post0PlatformIdentifier =
  (typeof POST0_PLATFORM_IDENTIFIERS)[number];

const post0PlatformIdentifiers = new Set<string>(POST0_PLATFORM_IDENTIFIERS);

export const isPost0Platform = (
  identifier: string
): identifier is Post0PlatformIdentifier =>
  post0PlatformIdentifiers.has(identifier);

export const requirePost0Platform = (
  identifier: string
): Post0PlatformIdentifier => {
  if (!isPost0Platform(identifier)) {
    throw new BadRequestException(`Unsupported Post0 platform: ${identifier}`);
  }

  return identifier;
};

export const hasUnlimitedChannels = (post0Guest = false) =>
  post0Guest || process.env.POST0_ENABLED === 'true';
