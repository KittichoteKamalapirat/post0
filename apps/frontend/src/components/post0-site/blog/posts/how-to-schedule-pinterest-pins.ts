import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const howToSchedulePinterestPins: Post0BlogPost = {
  slug: 'how-to-schedule-pinterest-pins',
  title: 'How to Schedule Pinterest Pins, Including Video Pins',
  description:
    'Schedule Pins from Pinterest’s Pin builder or with a scheduler that also posts your videos to TikTok, Reels and Shorts. Steps, limits and tips.',
  keyword: 'how to schedule pins on pinterest',
  publishAt: '2026-12-31T14:00:00Z',
  answer:
    'In Pinterest’s Pin builder, upload the image or video, add a title, description, link and board, then choose to publish at a later date and pick a time. Use a scheduler when the same video is also going to TikTok, Instagram Reels and YouTube Shorts.',
  shareLine: 'Pinterest’s Pin builder, and when to use an app.',
  body: `
## Option 1: Pinterest’s Pin builder

1. On pinterest.com, click **Create**, then **Pin**.
2. Upload your image or video.
3. Add a **title**, a **description** and the **link** people should visit.
4. Choose the **board**.
5. Choose **Publish at a later date**, pick the date and time, and click **Schedule**.

Scheduled Pins are listed on your profile under Pins, where you can change or delete them. Pinterest has moved this option around before, so if you do not see it, check that your account is a business account.

## Option 2: a scheduling app

Use an app when you want to:

- post the **same video as a Pin and on TikTok, Reels and Shorts**,
- plan Pins next to your other channels in **one calendar**, or
- **ask ChatGPT or Claude** to create the Pin.

Pick one that uses Pinterest’s **official API**. [Post0’s Pinterest scheduler](/schedule/pinterest) publishes image and video Pins to the board you choose, and the same video to [TikTok](/schedule/tiktok), [Instagram](/schedule/instagram) and [YouTube](/schedule/youtube).

## Which should you use?

| You want | Use |
|---|---|
| A few Pins a week | Pinterest’s Pin builder |
| Hundreds of image Pins from a spreadsheet | Pinterest’s bulk tools or a Pinterest-only tool |
| One short video on Pinterest, TikTok and Reels | A cross-posting scheduler |

## What makes a Pin work

Pinterest is a search engine as much as a feed. People search for recipes, outfits, room ideas and how-tos, then save what helps.

- Put the words people search for in the **title** and the first line of the description.
- Use a **vertical** image or video. A 2:3 image or a 9:16 video fills the screen.
- Always add a **link**. A Pin that leads somewhere useful keeps earning clicks for months, long after a TikTok stops getting views.
- Pin to the **most specific board** that fits, not a catch-all board.
`,
  faq: [
    {
      question: 'Can you schedule Pins for free?',
      answer: 'Yes. Pinterest’s Pin builder lets you publish at a later date at no cost.',
    },
    {
      question: 'Can you schedule video Pins?',
      answer:
        'Yes. Upload the video in the Pin builder and choose a later date, or use a scheduler that publishes video Pins.',
    },
    {
      question: 'Do I need a Pinterest business account to schedule?',
      answer:
        'Pinterest ties some features, including analytics, to business accounts. Converting is free and keeps your Pins and followers.',
    },
  ],
  sources: [
    {
      label: 'Pinterest: tools to help automate your Pin scheduling',
      url: 'https://create.pinterest.com/blog/tools-to-automate-pin-scheduling',
    },
    {
      label: 'Buffer: How to schedule Pinterest posts in 2026',
      url: 'https://buffer.com/resources/schedule-pinterest/',
    },
    { label: 'Pinterest Developers: API v5', url: 'https://developers.pinterest.com/docs/api/v5/' },
  ],
};
