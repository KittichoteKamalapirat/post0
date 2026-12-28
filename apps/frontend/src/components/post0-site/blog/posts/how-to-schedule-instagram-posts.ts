import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const howToScheduleInstagramPosts: Post0BlogPost = {
  slug: 'how-to-schedule-instagram-posts',
  title:
    'How to Schedule Instagram Posts: In the App, on Desktop, or with an App',
  description:
    'Yes, you can schedule Instagram posts. Here is how in the Instagram app, on a computer with Meta Business Suite, and with a scheduler that also posts elsewhere.',
  keyword: 'how to schedule instagram posts',
  publishAt: '2027-01-19T14:00:00Z',
  answer:
    'Yes. In the Instagram app, create the post, tap More options (or Advanced settings) on the last screen, turn on Schedule this post, pick a time and tap Schedule. Your account must be public. To schedule from a computer, use Meta Business Suite or a scheduling app.',
  shareLine: 'In the app, on desktop, or with a scheduler.',
  body: `
## Before you start: check your account

To schedule in the Instagram app, your account must be **public**. To let a scheduling app post for you, it must also be a **professional account** (Creator or Business). Switching is free and takes a minute. See [how to switch Instagram to a professional account](/blog/switch-instagram-to-professional-account).

## Option 1: schedule in the Instagram app

1. Tap **+** and choose **Post** (or Reel).
2. Pick your photos or video, edit them, and tap **Next**.
3. Write the caption, tag people and add a location if you want.
4. Tap **More options** or **Advanced settings** (the label depends on your app version) and turn on **Schedule this post**.
5. Choose the date and time, go back, and tap **Schedule**.

You can schedule up to **25 posts a day**, up to **30 days** ahead. Some paid Meta One plans raise that to a year. To change or delete one, open your profile menu and go to **Scheduled content**.

For Reels the steps are the same. See [how to schedule a Reel](/blog/how-to-schedule-instagram-reels).

## Option 2: schedule on a computer with Meta Business Suite

If your Instagram account is linked to a Facebook Page, Meta Business Suite can schedule Instagram and Facebook posts from a browser:

1. Open Meta Business Suite and choose **Create post**.
2. Select your Instagram account (and the Facebook Page, if you want both).
3. Add the media and caption.
4. Choose **Schedule**, pick the date and time, and confirm.

It is free, but it only covers Instagram and Facebook.

## Option 3: use a scheduling app

A scheduling app makes sense when you want to:

- plan from a **computer or your phone** with one calendar,
- post the **same video to TikTok and YouTube Shorts** at the same time, or
- run **several Instagram accounts** from one place.

Pick an app that uses **Instagram’s official API**. You connect with Instagram’s own login, so the app never sees your password. Through the API, Reels can be 3 seconds to 15 minutes long. Feed photos must be between 4:5 portrait and 1.91:1 landscape.

[Post0](/schedule/instagram) schedules Instagram Reels, photo posts and carousels from the web or the iPhone app, and can send the same video to TikTok and Shorts in one go.

## Which should you use?

| You want | Use |
|---|---|
| Free, Instagram only, from your phone | The Instagram app |
| Free, Instagram and Facebook, from a computer | Meta Business Suite |
| One calendar for Instagram, TikTok, YouTube and more | A scheduling app |
| Several Instagram accounts at once | A scheduling app. See [posting to multiple Instagram accounts](/blog/post-to-multiple-instagram-accounts) |

## Pick a good time

Scheduling is only half of it. Start with the [best time to post Reels](/blog/best-time-to-post-reels) and the free [best time to post on Instagram](/tools/best-time-to-post/instagram) tool, then adjust to when your own followers are active.
`,
  faq: [
    {
      question: 'Can you schedule Instagram posts for free?',
      answer:
        'Yes. The Instagram app and Meta Business Suite both schedule posts for free. Scheduling apps usually have a free plan with limits.',
    },
    {
      question: 'Why can’t I schedule posts on Instagram?',
      answer:
        'Scheduling in the Instagram app needs a public account. If yours is private, make it public, then update the app if the option still doesn’t show. Other scheduling apps need a professional (Creator or Business) account.',
    },
    {
      question: 'Can you schedule Instagram posts on desktop?',
      answer:
        'Yes, with Meta Business Suite (if your account is linked to a Facebook Page) or with a scheduling app that runs in the browser.',
    },
    {
      question: 'How far ahead can you schedule an Instagram post?',
      answer:
        'Up to 30 days ahead in the Instagram app, or up to a year with some paid Meta One plans. Scheduling apps can hold posts longer and publish them at the time you set.',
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
