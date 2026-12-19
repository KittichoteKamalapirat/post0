// Index of /guides pages. Each guide is its own page under
// src/app/(app)/guides/<slug>/page.tsx; list it here so the guides index,
// the sitemap and /llms.txt pick it up.

export type Post0Guide = {
  slug: string;
  title: string;
  summary: string;
  updatedOn: string;
};

export const POST0_GUIDES: Post0Guide[] = [
  {
    slug: 'social-media-automations',
    title: 'How to automate RSS drafts and replies on X',
    summary:
      'Turn new articles into drafts you can review, or have Post0 send a reply when a post on X reaches a like count you choose.',
    updatedOn: '2026-12-16',
  },
  {
    slug: 'post-one-video-to-tiktok-instagram-youtube',
    title: 'How to Post One Video to TikTok, Instagram and YouTube',
    summary:
      'Export one vertical video, check each platform’s limits, write one caption you adjust per platform, then publish to all three at once with a cross-posting app or by hand.',
    updatedOn: '2026-11-06',
  },
  {
    slug: 'tiktok-reels-shorts-video-specs',
    title: 'TikTok vs Reels vs Shorts: Video Specs Compared (2026)',
    summary:
      'One 1080×1920 (9:16) MP4 under 3 minutes works on all three. The platforms differ on maximum length, file size, frame rate and caption limits.',
    updatedOn: '2026-11-06',
  },
];
