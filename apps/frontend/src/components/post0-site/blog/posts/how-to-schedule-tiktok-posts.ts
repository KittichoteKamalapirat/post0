import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const howToScheduleTiktokPosts: Post0BlogPost = {
  slug: 'how-to-schedule-tiktok-posts',
  title: 'How to Schedule TikTok Posts (Web, and From Your Phone)',
  description:
    'TikTok’s own scheduler runs on the web and plans posts 15 minutes to 10 days ahead. To schedule from your phone, further ahead, or to several platforms, use a scheduling app.',
  keyword: 'how to schedule tiktok posts',
  publishAt: '2026-11-16T14:00:00Z',
  answer:
    'TikTok’s built-in scheduler works on tiktok.com in a web browser: upload the video, turn on Schedule, and pick a time 15 minutes to 10 days ahead. To schedule from your phone, further ahead, or to Instagram and YouTube at the same time, use an app that posts through TikTok’s official API.',
  shareLine: 'TikTok’s web scheduler, and when to use an app instead.',
  body: `
## Option 1: TikTok’s own scheduler (web)

1. Open tiktok.com in a browser on your computer and sign in.
2. Click **Upload** and choose your video.
3. Write the caption and set who can watch, and whether comments, Duets and Stitches are allowed.
4. Turn on **Schedule** and pick the date and time (15 minutes to 10 days from now). The time zone follows your computer.
5. Click **Schedule**.

Scheduled posts appear in the TikTok app too. To change one, TikTok has you delete it and schedule it again. TikTok has said the scheduler is for Creator and Business accounts.

## Option 2: a scheduling app

Use an app when you want to:

- schedule **from your phone**,
- plan **more than 10 days** ahead, or
- post the **same video to Reels and Shorts** at the same time.

Pick an app that uses TikTok’s **official Content Posting API**. You sign in with TikTok’s own login, the app never sees your password, and TikTok checks your account’s limits before posting.

With an API-based app, TikTok requires you to choose the privacy setting and the comment, Duet and Stitch options every time, and to say whether the video promotes a brand. That is TikTok’s rule, not the app’s.

## Which should you use?

| You want | Use |
|---|---|
| Free, a few days ahead, TikTok only | TikTok’s web scheduler |
| Schedule from your phone | A scheduling app |
| More than 10 days ahead | A scheduling app |
| Same video on TikTok, Reels and Shorts | A cross-posting app such as Post0 |

## Before you schedule

Make sure the video fits: 9:16 vertical, MP4, and 3 minutes or less if you use a scheduler. See [how long a TikTok can be](/blog/how-long-can-a-tiktok-video-be) and the right [TikTok video size](/blog/tiktok-video-size).
`,
  faq: [
    {
      question: 'Can you schedule TikTok posts on the app?',
      answer:
        'TikTok’s built-in scheduler is on the web. To schedule from your phone, use a scheduling app that posts through TikTok’s official API.',
    },
    {
      question: 'How far ahead can you schedule a TikTok?',
      answer:
        'TikTok’s own scheduler allows 15 minutes to 10 days. Scheduling apps can hold posts longer and send them at the time you choose.',
    },
    {
      question: 'Do scheduled TikToks get less reach?',
      answer:
        'TikTok has not said so. A video posted through TikTok’s official tools or API is published like any other post.',
    },
  ],
  sources: [
    {
      label: 'TikTok For Business: Video Scheduler',
      url: 'https://ads.tiktok.com/business/en-US/blog/introducing-video-scheduler-now-you-can-plan-tiktoks-in-advance',
    },
    {
      label: 'TikTok Content Posting API: direct post reference',
      url: 'https://developers.tiktok.com/doc/content-posting-api-reference-direct-post',
    },
    {
      label: 'TikTok content sharing guidelines',
      url: 'https://developers.tiktok.com/doc/content-sharing-guidelines',
    },
  ],
};
