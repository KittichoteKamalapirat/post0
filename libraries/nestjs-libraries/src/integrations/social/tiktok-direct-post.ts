import type { TikTokDto } from '../../dtos/posts/providers-settings/tiktok.dto';

// Drafts and inbox transfers have no publishing audience yet.
export function tiktokDirectPostError(settings: Partial<TikTokDto>) {
  if (settings.creator_info_loaded === false) {
    return 'Wait for the latest TikTok account permissions to load.';
  }
  if (settings.creator_can_post === false) {
    return 'TikTok says this account cannot publish another post right now. Please try again later.';
  }
  if (!settings.privacy_level) {
    return 'Choose who can see this TikTok post.';
  }
  if (
    settings.disclose &&
    !settings.brand_organic_toggle &&
    !settings.brand_content_toggle
  ) {
    return 'You need to indicate if your content promotes yourself, a third party, or both.';
  }
  if (
    settings.brand_content_toggle &&
    settings.privacy_level === 'SELF_ONLY'
  ) {
    return 'Branded content visibility cannot be set to private.';
  }
}
