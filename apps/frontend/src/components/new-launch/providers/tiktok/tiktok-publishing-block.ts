type TikTokDisclosureSettings = {
  content_posting_method?: 'DIRECT_POST' | 'UPLOAD';
  disclose?: boolean;
  brand_organic_toggle?: boolean;
  brand_content_toggle?: boolean;
};

export type TikTokDisclosureLabel = 'promotional' | 'paid';

export const TIKTOK_DISCLOSURE_REQUIRED_MESSAGE =
  'You need to indicate if your content promotes yourself, a third party, or both.';

export function getTikTokDisclosureLabel(
  settings: TikTokDisclosureSettings
): TikTokDisclosureLabel | null {
  if (!settings.disclose) {
    return null;
  }
  if (settings.brand_content_toggle) {
    return 'paid';
  }
  return settings.brand_organic_toggle ? 'promotional' : null;
}

export function getTikTokPublishingBlock(
  settings: TikTokDisclosureSettings
): string | null {
  if (
    settings.content_posting_method === 'DIRECT_POST' &&
    settings.disclose &&
    !getTikTokDisclosureLabel(settings)
  ) {
    return TIKTOK_DISCLOSURE_REQUIRED_MESSAGE;
  }

  return null;
}

// The publish button covers every selected channel, including collapsed rows.
export function tikTokDeclaration(
  channels: TikTokDisclosureSettings[]
): 'branded' | 'standard' | null {
  const direct = channels.filter((s) => s.content_posting_method !== 'UPLOAD');
  if (!direct.length) return null;
  return direct.some((s) => s.brand_content_toggle) ? 'branded' : 'standard';
}
