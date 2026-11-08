import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const howLongCanATiktokVideoBe: Post0BlogPost = {
  slug: 'how-long-can-a-tiktok-video-be',
  title: 'How Long Can a TikTok Video Be? App, Upload and Scheduler Limits',
  description:
    'TikTok videos can be up to 10 minutes when recorded in the app and longer when uploaded on some accounts. Scheduling apps can post 3 to 10 minutes depending on your account.',
  keyword: 'how long can a tiktok video be',
  publishAt: '2026-11-08T00:02:00Z',
  answer:
    'You can record TikToks of up to 10 minutes in the app, and many accounts can upload longer files, up to 60 minutes. Apps that post through TikTok’s API can publish 3 minutes for every creator, and 5 or 10 minutes on accounts TikTok allows.',
  shareLine: '10 minutes in the app. Scheduling apps: 3 to 10 minutes.',
  body: `
## The limits at a glance

| How you post | Maximum length |
|---|---|
| Record in the TikTok app | 10 minutes |
| Upload a file in the app or on the web | Up to 60 minutes on accounts that have it; TikTok is rolling this out gradually |
| A scheduling or cross-posting app (TikTok’s API) | 3 minutes for every creator; 5 or 10 minutes on some accounts |

## Why scheduling apps have their own limit

Apps like Post0 post through TikTok’s official Content Posting API. Before each post, the API tells the app the longest video **your** account may publish. Every creator can post at least 3 minutes; some accounts are allowed 5 or 10. A good app checks this before you hit post, instead of letting the upload fail.

If you want a video to go through a scheduler without surprises, keep it at **3 minutes or less**.

## How long should a TikTok be?

Long TikToks are allowed, but the For You feed still rewards videos people watch to the end. A practical guide:

- **Under 30 seconds** for trends, jokes and quick reactions.
- **30–90 seconds** for tips, tutorials and stories.
- **Several minutes** for content that is really a mini episode, where viewers expect it to be long.

Open **TikTok Studio → Analytics** for any video to see the average watch time and where people swiped away.

## Posting the same video to Reels and Shorts

A TikTok of 3 minutes or less also fits Instagram Reels and YouTube Shorts. Make sure you post the **original file**, not a download from TikTok, so there is no TikTok watermark on the other platforms. See [how long Instagram Reels can be](/blog/how-long-can-instagram-reels-be), [how long YouTube Shorts can be](/blog/how-long-can-youtube-shorts-be), or [how to post one video to all three](/guides/post-one-video-to-tiktok-instagram-youtube).
`,
  faq: [
    {
      question: 'Can a TikTok be an hour long?',
      answer:
        'Uploads of up to 60 minutes are rolling out to accounts gradually. Recording in the app is limited to 10 minutes.',
    },
    {
      question: 'Why does my scheduler only allow 3-minute TikToks?',
      answer:
        'Scheduling apps use TikTok’s API, which sets a limit per account. Every creator gets at least 3 minutes; some accounts are allowed 5 or 10.',
    },
  ],
  sources: [
    {
      label: 'TikTok Content Posting API: query creator info',
      url: 'https://developers.tiktok.com/doc/content-posting-api-reference-query-creator-info',
    },
    {
      label: 'TikTok Content Posting API: media transfer guide',
      url: 'https://developers.tiktok.com/doc/content-posting-api-media-transfer-guide',
    },
  ],
};
