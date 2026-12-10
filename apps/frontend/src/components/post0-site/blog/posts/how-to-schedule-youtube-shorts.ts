import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const howToScheduleYoutubeShorts: Post0BlogPost = {
  slug: 'how-to-schedule-youtube-shorts',
  title: 'How to Schedule YouTube Shorts: Set Visibility to Schedule',
  description:
    'Schedule a YouTube Short in YouTube Studio: set visibility to Schedule and pick a date, time and time zone. Steps for computer and phone, and how to change it.',
  keyword: 'how to schedule youtube shorts',
  publishAt: '2026-11-20T14:00:00Z',
  answer:
    'Upload the Short in YouTube Studio, and on the Visibility step choose Schedule, then pick the date, time and time zone and click Schedule. The video stays private until that moment, then goes public as a Short.',
  shareLine: 'Set visibility to Schedule in YouTube Studio.',
  body: `
## Schedule a Short on a computer

1. Sign in to YouTube Studio and click **Create**, then **Upload videos**.
2. Choose a square or vertical video of 3 minutes or less, so it publishes as a Short.
3. Add the title (up to 100 characters), description and audience setting.
4. On the **Visibility** step, open the **Schedule** card.
5. Set the date, time and time zone, then click **Schedule**.

YouTube’s help page notes you can also start from the YouTube app. If you do not see a schedule option on your phone, upload as private and schedule it from YouTube Studio.

## Change or cancel a scheduled Short

1. In YouTube Studio, open **Content** and select the video.
2. Under **Visibility**, keep it **Private** and choose a new time under **Schedule**.
3. To publish now instead, set visibility to **Public** and click **Publish**.

## Picking a time

There is no single best time for Shorts. Start with when your viewers are online: YouTube Studio shows it under **Analytics → Audience → When your viewers are on YouTube**. Schedule Shorts an hour or so before that peak.

## Scheduling one video to Shorts, TikTok and Reels

If the same vertical video also goes to TikTok and Instagram, you can schedule it to all three from one place with a cross-posting app instead of three separate schedulers. See [how to schedule TikTok posts](/blog/how-to-schedule-tiktok-posts), [how to schedule a Reel](/blog/how-to-schedule-instagram-reels), and [how to post one video to all three](/guides/post-one-video-to-tiktok-instagram-youtube).
`,
  faq: [
    {
      question: 'Do scheduled Shorts get fewer views?',
      answer:
        'YouTube has not said so. A scheduled Short goes public at the chosen time like any other upload.',
    },
    {
      question: 'Can I schedule a Short from my phone?',
      answer:
        'YouTube’s help says scheduling works from YouTube Studio or the YouTube app. If your app does not show it, upload as private and schedule in YouTube Studio.',
    },
  ],
  sources: [
    {
      label: 'YouTube Help: schedule your video’s publish time',
      url: 'https://support.google.com/youtube/answer/1270709',
    },
    {
      label: 'YouTube Help: upload YouTube Shorts',
      url: 'https://support.google.com/youtube/answer/12779649',
    },
  ],
};
