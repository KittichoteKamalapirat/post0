type TikTokDisclosureSettings = {
  content_posting_method?: 'DIRECT_POST' | 'UPLOAD';
  disclose?: boolean;
  brand_organic_toggle?: boolean;
  brand_content_toggle?: boolean;
};

export const TIKTOK_DISCLOSURE_REQUIRED_MESSAGE =
  'Choose Your brand, Branded content, or both before publishing commercial content.';

export function getTikTokPublishingBlock(
  settings: TikTokDisclosureSettings
): string | null {
  if (
    settings.content_posting_method === 'DIRECT_POST' &&
    settings.disclose &&
    !settings.brand_organic_toggle &&
    !settings.brand_content_toggle
  ) {
    return TIKTOK_DISCLOSURE_REQUIRED_MESSAGE;
  }

  return null;
}
