import { BadRequestException } from '@nestjs/common';
import {
  isPost0Platform,
  POST0_PLATFORM_IDENTIFIERS,
  isPost0McpPlatform,
  requirePost0Platform,
} from './post0-platform.policy';

describe('Post0 platform policy', () => {
  it('defines the Post0 web platforms', () => {
    expect(POST0_PLATFORM_IDENTIFIERS).toEqual([
      'instagram-standalone',
      'tiktok',
      'youtube',
      'facebook',
      'threads',
      'linkedin',
      'x',
      'pinterest',
    ]);
  });

  it.each(POST0_PLATFORM_IDENTIFIERS)('accepts %s', (identifier) => {
    expect(isPost0Platform(identifier)).toBe(true);
    expect(requirePost0Platform(identifier)).toBe(identifier);
  });

  it('keeps Pinterest out of MCP until that publishing flow is supported', () => {
    expect(isPost0McpPlatform('pinterest')).toBe(false);
    expect(isPost0McpPlatform('instagram-standalone')).toBe(true);
  });

  it.each(['instagram', 'youtube-shorts', ''])(
    'rejects unsupported identifier %p',
    (identifier) => {
      expect(isPost0Platform(identifier)).toBe(false);
      expect(() => requirePost0Platform(identifier)).toThrow(
        new BadRequestException(`Unsupported Post0 platform: ${identifier}`)
      );
    }
  );
});
