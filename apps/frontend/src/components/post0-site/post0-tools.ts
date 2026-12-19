import {
  CAPTION_LIMITS_CHECKED_ON,
  SAFE_ZONES_CHECKED_ON,
  VIDEO_SPECS_CHECKED_ON,
} from '@post0/frontend/components/post0-site/post0-video-specs';

// Index of /tools pages. Each tool is its own page under
// src/app/(app)/tools/<slug>/page.tsx; list it here so the tools index, the
// sitemap, /llms.txt and the footer pick it up.

export type Post0Tool = {
  slug: string;
  title: string;
  // Short name for the footer.
  label: string;
  summary: string;
  updatedOn: string;
};

// Update when the image, LinkedIn or YouTube numbers in these tools change.
export const SOCIAL_TOOLS_CHECKED_ON = '2026-12-19';

// LinkedIn posts are plain text. The 3,000 limit is LinkedIn's; the "see
// more" fold is what LinkedIn shows today, not a published number.
export const LINKEDIN_POST_LIMIT = 3000;
export const LINKEDIN_FOLD = { desktop: 210, mobile: 140 };

// YouTube Studio rejects titles over 100 characters and titles with < or >.
// How much of a title shows depends on the screen; these cut-offs are what
// creators see today, not numbers YouTube publishes.
export const YOUTUBE_TITLE_LIMIT = 100;
export const YOUTUBE_TITLE_VIEWS = [
  { id: 'mobile', label: 'Phone (estimate)', visible: 50 },
  { id: 'desktop', label: 'Desktop search (estimate)', visible: 70 },
];

// Update when the posting windows below change.
export const POSTING_WINDOWS_CHECKED_ON = '2026-11-13';

export const POST0_TOOLS: Post0Tool[] = [
  {
    slug: 'video-spec-checker',
    title: 'Video spec checker',
    label: 'Video spec checker',
    summary:
      'Drop a video to see if it meets TikTok, Instagram Reels and YouTube Shorts limits for length, file size, shape and format.',
    updatedOn: VIDEO_SPECS_CHECKED_ON,
  },
  {
    slug: 'safe-zone-checker',
    title: 'Safe zone checker for TikTok, Reels and Shorts',
    label: 'Safe zone checker',
    summary:
      'See where captions and buttons cover your vertical video on each app, and download a free 1080×1920 safe zone overlay template.',
    updatedOn: SAFE_ZONES_CHECKED_ON,
  },
  {
    slug: 'caption-hashtag-generator',
    title: 'Caption and hashtag generator',
    label: 'Caption generator',
    summary:
      'Turn a topic into caption hooks and a short set of relevant hashtags, then check the caption against TikTok, Instagram and YouTube limits.',
    updatedOn: CAPTION_LIMITS_CHECKED_ON,
  },
  {
    slug: 'best-time-to-post',
    title: 'Best time to post on TikTok, Instagram and YouTube',
    label: 'Best time to post',
    summary:
      'Starting posting times for today in your own time zone, converted from your audience’s time zone, plus where each app shows your real best time.',
    updatedOn: POSTING_WINDOWS_CHECKED_ON,
  },
  {
    slug: 'instagram-grid-maker',
    title: 'Instagram grid maker',
    label: 'Instagram grid maker',
    summary:
      'Split one picture into 3, 6, 9 or 12 posts that line up on the new 3:4 Instagram profile grid, numbered in posting order.',
    updatedOn: SOCIAL_TOOLS_CHECKED_ON,
  },
  {
    slug: 'instagram-carousel-splitter',
    title: 'Instagram carousel splitter',
    label: 'Carousel splitter',
    summary:
      'Cut a wide picture into 2 to 10 slides for a seamless swipe-through Instagram carousel, in 4:5, 1:1 or 3:4.',
    updatedOn: SOCIAL_TOOLS_CHECKED_ON,
  },
  {
    slug: 'linkedin-text-formatter',
    title: 'LinkedIn text formatter',
    label: 'LinkedIn text formatter',
    summary:
      'Make bold and italic text and bullet points for LinkedIn posts, count characters, and preview where “see more” cuts your hook.',
    updatedOn: SOCIAL_TOOLS_CHECKED_ON,
  },
  {
    slug: 'youtube-title-checker',
    title: 'YouTube title checker',
    label: 'YouTube title checker',
    summary:
      'Check a YouTube title against the 100-character limit and see where phones and desktop search cut it off.',
    updatedOn: SOCIAL_TOOLS_CHECKED_ON,
  },
];

// Starting posting windows for the best time to post tool, in the audience's
// local time. TikTok, Instagram and YouTube do not publish best times, so
// these are a rule of thumb (when people usually check their phones: before
// work, at lunch and in the evening), the same for every platform. The tool
// tells creators to replace them with their own analytics.
export type Post0PostingWindow = {
  startHour: number;
  endHour: number;
  label: string;
};

export const POST0_POSTING_WINDOWS: {
  weekday: Post0PostingWindow[];
  weekend: Post0PostingWindow[];
} = {
  weekday: [
    { startHour: 7, endHour: 9, label: 'Before work and school' },
    { startHour: 12, endHour: 13, label: 'Lunch break' },
    { startHour: 19, endHour: 21, label: 'Evening' },
  ],
  weekend: [
    { startHour: 10, endHour: 12, label: 'Late morning' },
    { startHour: 19, endHour: 21, label: 'Evening' },
  ],
};
