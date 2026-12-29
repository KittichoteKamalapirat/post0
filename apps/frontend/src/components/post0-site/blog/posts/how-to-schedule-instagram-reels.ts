import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const howToScheduleInstagramReels: Post0BlogPost = {
  slug: 'how-to-schedule-instagram-reels',
  title: 'How to Schedule a Reel on Instagram: Use Advanced Settings',
  description:
    'Schedule a Reel in the Instagram app from the Advanced settings screen, or with a scheduling app. Steps, limits, and which account you need.',
  keyword: 'how to schedule a reel on instagram',
  publishAt: '2026-11-18T14:00:00Z',
  answer:
    'In the Instagram app, create your Reel, open Advanced settings on the final screen, turn on Schedule this post, pick a time and tap Schedule. Your account must be public. To schedule the same video to TikTok and YouTube too, use a cross-posting app.',
  shareLine: 'In the Instagram app, or with a scheduling app.',
  body: `
## Schedule a Reel in the Instagram app

1. Make sure your account is **public**. Private accounts can’t schedule in the app.
2. Tap **+**, choose **Reel**, and add your video, audio and text.
3. Tap **Next** and write the caption.
4. Tap **More options** or **Advanced settings**, then turn on **Schedule this post** (the label varies slightly by app version).
5. Choose the date and time, go back, and tap **Schedule**.

You can schedule up to **25 posts a day**, up to **30 days** ahead. Some paid Meta One plans raise that to a year. You can see and edit scheduled Reels from your profile menu under **Scheduled content**.

## Schedule with an app

A scheduling app is useful when you want to plan from a computer, keep a calendar, or post the same video to TikTok and YouTube Shorts at the same time.

Apps post through Instagram’s official API, which has a few rules:

- Your Instagram account must be **professional**.
- Reels can be **3 seconds to 15 minutes** long and up to **300 MB**.
- The app connects with Instagram’s own login. Do not give any app your password.

## Before you schedule

Export at 1080×1920 (9:16). See the full [Instagram Reels size guide](/blog/instagram-reels-size) and [how long Reels can be](/blog/how-long-can-instagram-reels-be).

## Scheduling one video to three platforms

If the same Reel also goes to TikTok and Shorts, scheduling it three times in three apps is where mistakes happen. A cross-posting app such as Post0 lets you pick the video once, write the caption, and schedule all three. Compare the options in [how to post one video to TikTok, Instagram and YouTube](/guides/post-one-video-to-tiktok-instagram-youtube), and see [how to schedule TikTok posts](/blog/how-to-schedule-tiktok-posts).
`,
  faq: [
    {
      question: 'Why can’t I schedule a Reel on Instagram?',
      answer:
        'Scheduling in the Instagram app needs a public account. If yours is private, make it public, then update the app. Other scheduling apps need a professional (Creator or Business) account.',
    },
    {
      question: 'Can I edit a scheduled Reel?',
      answer:
        'Yes. Open your profile menu, go to Scheduled content, and edit the caption or time, or delete it.',
    },
  ],
  sources: [
    {
      label: 'Instagram Help: schedule posts and Reels',
      url: 'https://help.instagram.com/iphone-app/439971288310029',
    },
    {
      label: 'Meta: schedule further ahead with Meta One',
      url: 'https://www.meta.com/help/subscriptions/1931535524918664/',
    },
    {
      label: 'Meta: Instagram Platform content publishing',
      url: 'https://developers.facebook.com/docs/instagram-platform/content-publishing',
    },
  ],
};
