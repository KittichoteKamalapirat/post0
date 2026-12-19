import { describe, expect, it } from 'vitest';
import {
  tikTokDeclaration,
  getTikTokDisclosureLabel,
  getTikTokPublishingBlock,
} from './tiktok-publishing-block';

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
      'You need to indicate if your content promotes yourself, a third party, or both.'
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

  it('does not block direct posting when disclosure is off', () => {
    expect(
      getTikTokPublishingBlock({
        content_posting_method: 'DIRECT_POST',
        disclose: false,
        brand_organic_toggle: false,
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

describe('getTikTokDisclosureLabel', () => {
  it('has no label before a disclosure type is chosen', () => {
    expect(
      getTikTokDisclosureLabel({
        disclose: true,
        brand_organic_toggle: false,
        brand_content_toggle: false,
      })
    ).toBeNull();
  });

  it('labels Your brand alone as promotional content', () => {
    expect(
      getTikTokDisclosureLabel({
        disclose: true,
        brand_organic_toggle: true,
        brand_content_toggle: false,
      })
    ).toBe('promotional');
  });

  it('labels Branded content alone as a paid partnership', () => {
    expect(
      getTikTokDisclosureLabel({
        disclose: true,
        brand_organic_toggle: false,
        brand_content_toggle: true,
      })
    ).toBe('paid');
  });

  it('labels Your brand with Branded content as a paid partnership', () => {
    expect(
      getTikTokDisclosureLabel({
        disclose: true,
        brand_organic_toggle: true,
        brand_content_toggle: true,
      })
    ).toBe('paid');
  });

  it('has no label while disclosure is off', () => {
    expect(
      getTikTokDisclosureLabel({
        disclose: false,
        brand_organic_toggle: true,
        brand_content_toggle: true,
      })
    ).toBeNull();
  });
});

describe('tikTokDeclaration', () => {
  it('omits the direct-post declaration for inbox-only posts', () => {
    expect(tikTokDeclaration([])).toBeNull();
    expect(tikTokDeclaration([{ content_posting_method: 'UPLOAD' }])).toBeNull();
  });

  it('includes the branded policy only for direct branded content', () => {
    expect(tikTokDeclaration([
      { content_posting_method: 'DIRECT_POST', brand_organic_toggle: true },
      { content_posting_method: 'UPLOAD', brand_content_toggle: true },
    ])).toBe('standard');
    expect(tikTokDeclaration([
      { content_posting_method: 'DIRECT_POST' },
      { content_posting_method: 'DIRECT_POST', brand_content_toggle: true },
    ])).toBe('branded');
  });
});
