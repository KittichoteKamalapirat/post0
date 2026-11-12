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

// Pinterest is available through the web composer first. MCP support needs a
// separate reviewed posting flow before it can be offered to MCP clients.
export const isPost0McpPlatform = (identifier: string): boolean =>
  identifier !== 'pinterest' && isPost0Platform(identifier);

export const requirePost0Platform = (
  identifier: string
): Post0PlatformIdentifier => {
  if (!isPost0Platform(identifier)) {
    throw new BadRequestException(`Unsupported Post0 platform: ${identifier}`);
  }

  return identifier;
};
