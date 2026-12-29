// Upload limits for short vertical video when publishing through each
// platform's official API (the way Post0 and other schedulers post). Used by
// the specs guide and the free video spec checker. Every value links to the
// official page it came from; update `checkedOn` when you re-verify.

export const VIDEO_SPECS_CHECKED_ON = '2026-11-06';

export type Post0PlatformId = 'tiktok' | 'reels' | 'shorts';

export type Post0VideoSpec = {
  id: Post0PlatformId;
  name: string;
  minSeconds: number | null;
  maxSeconds: number;
  maxSecondsNote: string;
  maxBytes: number;
  maxBytesLabel: string;
  formats: string;
  mimeTypes: string[];
  frameRate: string;
  resolution: string;
  aspect: string;
  // Allowed width/height range for the checker. Shorts must be square or
  // vertical; Reels recommend 9:16 but accept others.
  maxAspect: number;
  captionLimit: string;
  titleLimit: string;
  cover: string;
  sources: { label: string; url: string }[];
};

const MB = 1024 * 1024;
const GB = 1024 * MB;

export const POST0_VIDEO_SPECS: Post0VideoSpec[] = [
  {
    id: 'tiktok',
    name: 'TikTok',
    minSeconds: null,
    maxSeconds: 180,
    maxSecondsNote:
      '3 minutes for every creator through the API. Some accounts can post 5 or 10 minutes; the API checks each account’s own limit, up to 10 minutes.',
    maxBytes: 4 * GB,
    maxBytesLabel: '4 GB',
    formats: 'MP4 (recommended), MOV, WebM; H.264 recommended, H.265, VP8, VP9',
    mimeTypes: ['video/mp4', 'video/quicktime', 'video/webm'],
    frameRate: '23–60 fps',
    resolution: '360–4096 px on each side',
    aspect: '9:16 vertical recommended (1080×1920)',
    maxAspect: Infinity,
    captionLimit: '2,200 characters, including hashtags and mentions',
    titleLimit: 'No separate title; the caption is the title',
    cover: 'Pick a frame from the video (defaults to the first frame)',
    sources: [
      {
        label: 'TikTok Content Posting API: media transfer guide',
        url: 'https://developers.tiktok.com/doc/content-posting-api-media-transfer-guide',
      },
      {
        label: 'TikTok Content Posting API: direct post reference',
        url: 'https://developers.tiktok.com/doc/content-posting-api-reference-direct-post',
      },
      {
        label: 'TikTok Content Posting API: query creator info',
        url: 'https://developers.tiktok.com/doc/content-posting-api-reference-query-creator-info',
      },
    ],
  },
  {
    id: 'reels',
    name: 'Instagram Reels',
    minSeconds: 3,
    maxSeconds: 900,
    maxSecondsNote: '3 seconds to 15 minutes when published through the API.',
    maxBytes: 300 * MB,
    maxBytesLabel: '300 MB',
    formats: 'MP4 or MOV; H.264 or HEVC video, AAC audio up to 48 kHz',
    mimeTypes: ['video/mp4', 'video/quicktime'],
    frameRate: '23–60 fps',
    resolution: 'Up to 1920 px wide; bitrate up to 25 Mbps',
    aspect: '9:16 vertical recommended (1080×1920)',
    maxAspect: Infinity,
    captionLimit: '2,200 characters',
    titleLimit: 'No separate title; the caption is the title',
    cover: 'Choose a frame or upload a cover image',
    sources: [
      {
        label: 'Meta: Instagram Platform content publishing',
        url: 'https://developers.facebook.com/docs/instagram-platform/content-publishing',
      },
      {
        label: 'Meta: Instagram media reference (Reels specs)',
        url: 'https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media',
      },
    ],
  },
  {
    id: 'shorts',
    name: 'YouTube Shorts',
    minSeconds: null,
    maxSeconds: 180,
    maxSecondsNote:
      'Up to 3 minutes. Square or vertical videos uploaded after October 15, 2024 count as Shorts.',
    maxBytes: 256 * GB,
    maxBytesLabel: '256 GB',
    formats: 'Any common video format; MP4 with H.264 is the safe choice',
    mimeTypes: [],
    frameRate: 'Keep the source frame rate (24–60 fps)',
    resolution: '1080×1920 recommended',
    aspect: 'Square or vertical (wider than square is not a Short)',
    maxAspect: 1,
    captionLimit: 'Description up to 5,000 bytes',
    titleLimit: 'Title up to 100 characters',
    cover: 'Pick a frame from the video when uploading in the app',
    sources: [
      {
        label: 'YouTube Help: Shorts up to 3 minutes',
        url: 'https://support.google.com/youtube/answer/15424877',
      },
      {
        label: 'YouTube Help: upload YouTube Shorts',
        url: 'https://support.google.com/youtube/answer/12779649',
      },
      {
        label: 'YouTube Data API: videos.insert',
        url: 'https://developers.google.com/youtube/v3/docs/videos/insert',
      },
      {
        label: 'YouTube API: required minimum functionality',
        url: 'https://developers.google.com/youtube/terms/required-minimum-functionality',
      },
    ],
  },
];

// A file that passes all three: the strictest limit on each axis.
export const POST0_SAFE_SPEC = {
  resolution: '1080×1920 (9:16)',
  format: 'MP4, H.264 video, AAC audio',
  frameRate: '30 fps',
  length: '3 seconds to 3 minutes',
  size: 'Under 300 MB',
};

// Areas each app covers with its own interface on a 1080×1920 vertical video,
// in pixels from each edge. None of the platforms publish these numbers for
// organic posts, so they are rules of thumb with some margin, measured from
// the apps on common phones. Used by the safe zone checker and kept in line
// with the safe zones blog post (the shared area is the largest margin on
// each edge).
export const SAFE_ZONES_CHECKED_ON = '2026-11-13';

export type Post0SafeZone = {
  id: Post0PlatformId;
  name: string;
  top: number;
  bottom: number;
  left: number;
  right: number;
  covers: { top: string; bottom: string; right: string };
};

export const POST0_SAFE_ZONES: Post0SafeZone[] = [
  {
    id: 'tiktok',
    name: 'TikTok',
    top: 160,
    bottom: 450,
    left: 60,
    right: 140,
    covers: {
      top: 'Following / For You tabs, search',
      bottom: 'Username, caption, sound',
      right: 'Profile, like, comment, save, share',
    },
  },
  {
    id: 'reels',
    name: 'Instagram Reels',
    top: 220,
    bottom: 420,
    left: 60,
    right: 120,
    covers: {
      top: 'Reels title, camera',
      bottom: 'Username, caption, audio',
      right: 'Like, comment, share, more',
    },
  },
  {
    id: 'shorts',
    name: 'YouTube Shorts',
    top: 250,
    bottom: 400,
    left: 60,
    right: 150,
    covers: {
      top: 'Search, menu',
      bottom: 'Channel, title, subscribe, sound',
      right: 'Like, dislike, comment, share, remix',
    },
  },
];

// The area that clears all three apps.
export const POST0_SHARED_SAFE_ZONE = {
  top: Math.max(...POST0_SAFE_ZONES.map((zone) => zone.top)),
  bottom: Math.max(...POST0_SAFE_ZONES.map((zone) => zone.bottom)),
  left: Math.max(...POST0_SAFE_ZONES.map((zone) => zone.left)),
  right: Math.max(...POST0_SAFE_ZONES.map((zone) => zone.right)),
};

// Numeric caption limits for the caption and hashtag generator. Same sources
// as the caption rows of POST0_VIDEO_SPECS, plus Instagram's five-hashtag
// limit (2025) and YouTube's hashtag rules.
export const CAPTION_LIMITS_CHECKED_ON = '2026-11-13';

export const POST0_CAPTION_LIMITS = {
  tiktokCaptionChars: 2200,
  instagramCaptionChars: 2200,
  instagramHashtags: 5,
  youtubeTitleChars: 100,
  youtubeDescriptionBytes: 5000,
  // YouTube ignores every hashtag on a video that has more than 60.
  youtubeMaxHashtags: 60,
  sources: [
    {
      label: 'TikTok Content Posting API: direct post reference',
      url: 'https://developers.tiktok.com/doc/content-posting-api-reference-direct-post',
    },
    {
      label: 'Meta: Instagram Platform content publishing',
      url: 'https://developers.facebook.com/docs/instagram-platform/content-publishing',
    },
    {
      label: 'BetaNews: Instagram puts a limit on hashtag usage',
      url: 'https://betanews.com/article/instagram-puts-a-limit-on-hashtag-usage',
    },
    {
      label: 'YouTube Data API: videos resource (title and description limits)',
      url: 'https://developers.google.com/youtube/v3/docs/videos',
    },
    {
      label: 'YouTube Help: find playlists and videos using hashtags',
      url: 'https://support.google.com/youtube/answer/6390658',
    },
  ],
};
