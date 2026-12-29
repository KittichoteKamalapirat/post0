import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const instagramStorySize: Post0BlogPost = {
  slug: 'instagram-story-size',
  title: 'Instagram Story Size: 1080×1920 Pixels (9:16)',
  description:
    'The best Instagram Story size is 1080×1920 pixels (9:16). See the limits for photos and videos, how to fit any picture, and where to keep text clear.',
  keyword: 'instagram story size',
  publishAt: '2027-02-02T14:00:00Z',
  answer:
    'Make Instagram Stories 1080×1920 pixels, a 9:16 vertical frame, for both photos and videos. Keep text and faces away from the top 270 pixels and the bottom, where Instagram shows your name and the reply box. If you post with a scheduling app, a Story video can be 3 to 60 seconds long.',
  shareLine: '1080×1920 at 9:16, for photos and videos.',
  body: `
## Instagram Story dimensions

| Setting | Best choice |
|---|---|
| Size | 1080×1920 pixels |
| Shape | 9:16 vertical |
| Photo format | JPG |
| Video format | MP4 or MOV |

Photos and videos use the same size. It is also the same size as a Reel, a TikTok and a YouTube Short, so one vertical file works for all of them.

## Limits when you use a scheduling app

Scheduling apps post through Instagram’s official connection. Instagram sets these limits for them:

| | Story photo | Story video |
|---|---|---|
| File type | JPEG | MP4 or MOV |
| Largest file | 8 MB | 100 MB |
| Length | — | 3 to 60 seconds |
| Frame rate | — | 23 to 60 fps |

If your video is longer than 60 seconds, cut it into parts and post each part as its own Story.

## Keep the top and bottom clear

Instagram puts your name and picture over the top of a Story, and the reply box near the bottom. Text in those places is hard to read.

Instagram doesn’t give exact numbers for normal Stories, but Meta does for Story **ads**. On a 1080×1920 picture, its advice works out to:

| Edge | Meta’s advice for ads | In pixels |
|---|---|---|
| Top | 14% | About 270 |
| Bottom | 35% | About 670 |
| Each side | 6% | About 65 |

Ads need more room at the bottom because they have a button there. For a normal Story, use the same space at the top and sides, and keep at least the bottom 270 pixels free. That last number is our own rule of thumb, not an official one.

## What if your picture is a different shape?

A square or wide picture still works, but it won’t fill the screen. Instagram can crop it or show empty space around it. You can fix it in three ways:

- **Crop it to 9:16.** This is best when the subject is in the middle.
- **Put it on a 1080×1920 background.** Use a plain color or a blurred copy of the picture. Nothing gets cut off.
- **Zoom in inside Instagram.** Pinch with two fingers until the picture fills the screen, then move it into place.

## Why does my Story look blurry?

- **The file is too small.** A picture less than 1080 pixels wide gets stretched. Start with a bigger one.
- **It was saved from another app.** Chat apps often make pictures smaller. Use the original file.
- **You zoomed in a lot.** Crop the original instead, and export it at 1080×1920.

## Post it at the right time

A Story disappears after 24 hours, so post it when your followers are awake. You can [schedule Instagram Stories](/blog/how-to-schedule-instagram-stories) for free in Meta Business Suite, or with an app like [Post0](/schedule/instagram) if you also post to TikTok and YouTube.

Making a Reel instead? See the [Instagram Reels size](/blog/instagram-reels-size), and check your video with the free [video spec checker](/tools/video-spec-checker).
`,
  faq: [
    {
      question: 'What is the size of an Instagram Story in pixels?',
      answer:
        '1080 pixels wide and 1920 pixels tall. That is a 9:16 vertical shape, for photos and videos.',
    },
    {
      question: 'Is an Instagram Story the same size as a Reel?',
      answer:
        'Yes. Both are 1080×1920 pixels at 9:16. Reels have more buttons and text on top, so keep more space clear on the right side and at the bottom.',
    },
    {
      question: 'How long can an Instagram Story video be?',
      answer:
        'If you post with a scheduling app, 3 to 60 seconds. Cut a longer video into parts and post them one after another.',
    },
    {
      question: 'Can I post a horizontal photo to my Story?',
      answer:
        'Yes, but it won’t fill the screen. Crop it to 9:16, or put it on a 1080×1920 background so nothing gets cut off.',
    },
  ],
  sources: [
    {
      label: 'Meta: Instagram media reference (Story photo and video limits)',
      url: 'https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media',
    },
    {
      label: 'Meta: design requirements for Instagram Stories ads',
      url: 'https://www.facebook.com/business/help/2222978001316177',
    },
    {
      label: 'Meta ads guide: video ads on Instagram Stories',
      url: 'https://www.facebook.com/business/ads-guide/update/video/instagram-story',
    },
  ],
};
