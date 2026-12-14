import { tiktokDirectPostError } from './social/tiktok-direct-post';
import type { TikTokDto } from '../dtos/posts/providers-settings/tiktok.dto';
import { BadRequestException } from '@nestjs/common';

export const POST0_MAX_DESTINATIONS_PER_BATCH = 10;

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

export const POST0_CAPTION_LIMITS: Record<Post0PlatformIdentifier, number> = {
  'instagram-standalone': 2200,
  tiktok: 2000,
  youtube: 5000,
  facebook: 63206,
  threads: 500,
  linkedin: 3000,
  x: 280,
  pinterest: 800,
};

export function containsVideo(image: string | null | undefined | { path?: string }[]): boolean {
  if (!image) return false;
  try {
    const files = typeof image === 'string' ? JSON.parse(image) : image;
    return Array.isArray(files) && files.some(file =>
      typeof file?.path === 'string' && /\.mp4$/i.test(file.path.split(/[?#]/)[0])
    );
  } catch {
    return false;
  }
}

export function validateBatchPhotos(
  provider: Post0PlatformIdentifier,
  settings: { post_type?: string },
  count: number
) {
  if (provider === 'youtube' ||
      (provider === 'instagram-standalone' && settings.post_type !== 'post')) {
    throw new BadRequestException('Photos require a photo channel and Instagram feed posts.');
  }
  if (provider === 'x' && count > 4) {
    throw new BadRequestException('X accepts up to four photos.');
  }
  if (provider === 'pinterest' && count > 1) {
    throw new BadRequestException('Choose one image for a Pin.');
  }
}

export function validateBatchSettings(
  provider: Post0PlatformIdentifier,
  settings: Partial<TikTokDto>
) {
  if (provider === 'tiktok' && settings.content_posting_method === 'DIRECT_POST') {
    const error = tiktokDirectPostError(settings);
    if (error) throw new BadRequestException(error);
  }
}
