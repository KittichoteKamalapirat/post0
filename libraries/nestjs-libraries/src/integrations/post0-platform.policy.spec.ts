import { BadRequestException } from '@nestjs/common';
import {
  isPost0Platform,
  POST0_PLATFORM_IDENTIFIERS,
  requirePost0Platform,
} from './post0-platform.policy';

describe('Post0 platform policy', () => {
  it('defines exactly the approved Post0 platforms', () => {
    expect(POST0_PLATFORM_IDENTIFIERS).toEqual([
      'instagram-standalone',
      'tiktok',
      'youtube',
    ]);
  });

  it.each(POST0_PLATFORM_IDENTIFIERS)('accepts %s', (identifier) => {
    expect(isPost0Platform(identifier)).toBe(true);
    expect(requirePost0Platform(identifier)).toBe(identifier);
  });

  it.each(['instagram', 'facebook', 'x', 'youtube-shorts', ''])(
    'rejects unsupported identifier %p',
    (identifier) => {
      expect(isPost0Platform(identifier)).toBe(false);
      expect(() => requirePost0Platform(identifier)).toThrow(
        new BadRequestException(`Unsupported Post0 platform: ${identifier}`)
      );
    }
  );
});
