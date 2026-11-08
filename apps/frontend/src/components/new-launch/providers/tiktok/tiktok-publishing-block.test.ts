import { describe, expect, it } from 'vitest';
import { getTikTokPublishingBlock } from './tiktok-publishing-block';

describe('getTikTokPublishingBlock', () => {
  it('blocks direct posting when disclosure is enabled without a disclosure type', () => {
    expect(
      getTikTokPublishingBlock({
        content_posting_method: 'DIRECT_POST',
        disclose: true,
        brand_organic_toggle: false,
        brand_content_toggle: false,
      })
    ).toBe(
      'Choose Your brand, Branded content, or both before publishing commercial content.'
    );
  });

  it('allows direct posting when at least one disclosure type is selected', () => {
    expect(
      getTikTokPublishingBlock({
        content_posting_method: 'DIRECT_POST',
        disclose: true,
        brand_organic_toggle: true,
        brand_content_toggle: false,
      })
    ).toBeNull();
  });

  it('does not block upload-only posts', () => {
    expect(
      getTikTokPublishingBlock({
        content_posting_method: 'UPLOAD',
        disclose: true,
        brand_organic_toggle: false,
        brand_content_toggle: false,
      })
    ).toBeNull();
  });
});
