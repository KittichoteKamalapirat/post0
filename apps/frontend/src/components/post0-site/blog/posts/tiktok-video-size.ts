import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const tiktokVideoSize: Post0BlogPost = {
  slug: 'tiktok-video-size',
  title: 'TikTok Video Size: Dimensions, Aspect Ratio and File Limits',
  description:
    'The best TikTok video size is 1080×1920 pixels (9:16). Full limits for resolution, file size, format and frame rate when you post from the app or a scheduler.',
  keyword: 'tiktok video dimensions',
  publishAt: '2026-11-08T00:05:00Z',
  answer:
    'Make TikTok videos 1080×1920 pixels, a 9:16 vertical frame, as an MP4 with H.264 video. Through TikTok’s API, videos can be 360 to 4096 pixels on each side, 23–60 fps, and up to 4 GB.',
  shareLine: '1080×1920 at 9:16, MP4 with H.264.',
  body: `
## TikTok video specs

| Setting | Recommended | Limit through the API |
|---|---|---|
| Resolution | 1080×1920 | 360–4096 pixels on each side |
| Aspect ratio | 9:16 vertical | Other ratios are accepted with bars |
| Format | MP4 | MP4, MOV or WebM |
| Codec | H.264 | H.264, H.265, VP8 or VP9 |
| Frame rate | 30 fps | 23–60 fps |
| File size | Well under 1 GB | 4 GB |
| Length | Up to 3 minutes for any scheduler | 3, 5 or 10 minutes depending on the account |

## Why 1080×1920

A 9:16 frame fills the whole phone screen. Horizontal videos play with large black bars above and below, which makes them look small in the For You feed. 1080×1920 is also what Instagram Reels and YouTube Shorts recommend, so one export works for all three.

## Frame rate

TikTok accepts 23 to 60 fps. Export at the frame rate you filmed, usually 30 fps. Converting 24 fps footage to 60 fps does not make it smoother and makes the file bigger.

## Leave room for the interface

TikTok puts the caption, sound name and buttons over the bottom and right side of the video. Keep text, faces and products in the middle of the frame.

## Check your file

Drop your export into the free [video spec checker](/tools/video-spec-checker) to see if it passes TikTok, Reels and Shorts. For length, read [how long a TikTok can be](/blog/how-long-can-a-tiktok-video-be).
`,
  faq: [
    {
      question: 'What is the TikTok aspect ratio?',
      answer: '9:16 vertical, which is 1080×1920 pixels.',
    },
    {
      question: 'Can I upload a horizontal video to TikTok?',
      answer:
        'Yes, but it plays with black bars and looks small. Crop it to 9:16 for the best result.',
    },
    {
      question: 'What is the TikTok file size limit?',
      answer: 'Up to 4 GB through TikTok’s API, which scheduling apps use.',
    },
  ],
  sources: [
    {
      label: 'TikTok Content Posting API: media transfer guide',
      url: 'https://developers.tiktok.com/doc/content-posting-api-media-transfer-guide',
    },
    {
      label: 'TikTok Content Posting API: query creator info',
      url: 'https://developers.tiktok.com/doc/content-posting-api-reference-query-creator-info',
    },
  ],
};
