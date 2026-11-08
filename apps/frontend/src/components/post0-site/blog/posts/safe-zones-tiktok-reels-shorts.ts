import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const safeZonesTiktokReelsShorts: Post0BlogPost = {
  slug: 'safe-zones-tiktok-reels-shorts',
  title: 'Safe Zones for TikTok, Instagram Reels and YouTube Shorts',
  description:
    'Where captions, buttons and usernames cover your vertical video on TikTok, Reels and Shorts, and one safe area that works on all three.',
  keyword: 'instagram reels safe zone',
  publishAt: '2026-11-30T14:00:00Z',
  answer:
    'All three apps cover the bottom of the video with the caption and username, and the right side with like, comment and share buttons. On a 1080×1920 video, keep text and faces inside the middle area: about 250 px from the top, 450 px from the bottom, 60 px from the left and 150 px from the right. That clears all three apps.',
  shareLine: 'One safe area that clears all three apps.',
  body: `
## What covers your video

| Area | TikTok | Instagram Reels | YouTube Shorts |
|---|---|---|---|
| Top | Following / For You tabs, search | Reels title, camera | Search, menu |
| Right | Profile, like, comment, save, share | Like, comment, share, more | Like, dislike, comment, share, remix |
| Bottom | Username, caption, sound | Username, caption, audio | Channel, title, subscribe, sound |

The exact size changes with the phone, the caption length and app updates, and none of the three platforms publish fixed pixel numbers for organic posts. That is why a safe area with margin is more useful than exact figures.

## One safe area for all three

For a 1080×1920 frame, keep anything people must read or see inside this box:

| Edge | Keep clear |
|---|---|
| Top | 250 px |
| Bottom | 450 px |
| Left | 60 px |
| Right | 150 px |

That leaves roughly a 870×1220 px area in the middle. Faces, on-screen text, product shots and subtitles belong there. Backgrounds can fill the whole frame.

Treat this as a rule of thumb, not an official spec. Captions that run to several lines cover more of the bottom.

## How to check before posting

1. Make a template in your editor: a 1080×1920 frame with the box above drawn as a guide layer you hide on export.
2. Before posting, save the video as a draft in each app and watch it full screen.
3. Keep captions short. A two-line caption covers far less than a long one that is expanded.

## Subtitles

Burned-in subtitles are the most common thing to get covered. Place them just above the bottom safe line, around 1400–1450 px from the top, not at the very bottom of the frame.

## Related

See the right size for each: [TikTok](/blog/tiktok-video-size), [Instagram Reels](/blog/instagram-reels-size) and [YouTube Shorts](/blog/youtube-shorts-size-aspect-ratio).
`,
  faq: [
    {
      question: 'What is the TikTok safe zone?',
      answer:
        'Keep important content out of the bottom area (caption, username, sound) and the right edge (buttons). On 1080×1920, about 450 px from the bottom and 150 px from the right is a safe margin.',
    },
    {
      question: 'Is the YouTube Shorts safe zone different?',
      answer:
        'Slightly, because the buttons and title sit in different places. The shared safe area in this article clears TikTok, Reels and Shorts.',
    },
  ],
};
