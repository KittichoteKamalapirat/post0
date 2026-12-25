// Index of /guides pages. Each guide is its own page under
// src/app/(app)/guides/<slug>/page.tsx; list it here so the guides index,
// the sitemap and /llms.txt pick it up.

export type Post0Guide = {
  slug: string;
  title: string;
  // Short name for the footer.
  label: string;
  summary: string;
  updatedOn: string;
};

export const POST0_GUIDES: Post0Guide[] = [
  {
    slug: 'post-one-video-to-tiktok-instagram-youtube',
    title: 'How to Post One Video to TikTok, Instagram and YouTube',
    label: 'Post one video everywhere',
    summary:
      'Export one vertical video, check each platform’s limits, write one caption you adjust per platform, then publish to all three at once with a cross-posting app or by hand.',
    updatedOn: '2026-11-06',
  },
  {
    slug: 'tiktok-reels-shorts-video-specs',
    title: 'TikTok vs Reels vs Shorts: Video Specs Compared (2026)',
    label: 'Video specs compared',
    summary:
      'One 1080×1920 (9:16) MP4 under 3 minutes works on all three. The platforms differ on maximum length, file size, frame rate and caption limits.',
    updatedOn: '2026-11-06',
  },
  {
    slug: 'how-much-does-a-social-media-scheduler-cost',
    title: 'How Much Does a Social Media Scheduler Cost?',
    label: 'What schedulers cost',
    summary:
      'Paid monthly, most schedulers cost $5 to $39 for one to three accounts and $15 to $60 for ten. Real prices for ten tools, what pushes the price up and what people forget to budget for.',
    updatedOn: '2026-12-25',
  },
  {
    slug: 'post-videos-from-chatgpt-or-claude',
    title: 'Apps That Post Videos from ChatGPT and Claude, Compared',
    label: 'Post from ChatGPT or Claude',
    summary:
      'ChatGPT and Claude cannot post by themselves. Five apps that let them publish to TikTok, Instagram and YouTube, what each free plan covers and how each one gets your video file.',
    updatedOn: '2026-12-25',
  },
];
