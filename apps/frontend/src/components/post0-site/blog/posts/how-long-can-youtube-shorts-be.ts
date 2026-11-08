import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const howLongCanYoutubeShortsBe: Post0BlogPost = {
  slug: 'how-long-can-youtube-shorts-be',
  title: 'How Long Can YouTube Shorts Be? (3 Minutes, Explained)',
  description:
    'YouTube Shorts can be up to 3 minutes long if the video is square or vertical. What counts as a Short, what happens past 3 minutes, and the best length to aim for.',
  keyword: 'how long can youtube shorts be',
  publishAt: '2026-11-08T00:00:00Z',
  answer:
    'A YouTube Short can be up to 3 minutes long. Since October 15, 2024, any square or vertical video of 3 minutes or less is treated as a Short. Anything longer, or wider than square, is uploaded as a regular video.',
  shareLine: 'Up to 3 minutes, square or vertical. Here is what counts.',
  body: `
## The rule: 3 minutes, square or vertical

YouTube decides whether a video is a Short from two things: its length and its shape. If the video is **3 minutes or shorter** and its aspect ratio is **square (1:1) or vertical (like 9:16)**, YouTube treats it as a Short. You do not need to add #Shorts to the title for this to happen.

Before October 15, 2024 the limit was 60 seconds. Many older articles still say that, so if you read “Shorts must be under a minute”, it is out of date.

| Video | What YouTube does |
|---|---|
| Vertical or square, 3 minutes or less | Short |
| Vertical or square, over 3 minutes | Regular (long-form) video |
| Horizontal (16:9), any length | Regular video |

## What happens if your video is longer

A vertical video of 3 minutes and 10 seconds is not a Short. It goes to your channel’s Videos tab and is recommended like any long-form upload. If you want it in the Shorts feed, trim it to 3:00 or less before uploading. The YouTube app offers **Edit into a Short** when you pick a longer clip, which lets you cut a section out of it.

One more thing to know: YouTube says Shorts longer than 1 minute that have an active Content ID claim can be blocked. If you use a copyrighted song, keep that Short under a minute or use music from YouTube’s own library.

## How long should a Short be?

The limit is 3 minutes, but most Shorts that do well are much shorter. The Shorts feed is swiped, so what matters is whether people keep watching. A useful way to decide:

- **Under 30 seconds** for one idea, a joke, a quick tip or a before-and-after.
- **30–60 seconds** for a short tutorial or a story with a payoff.
- **1–3 minutes** only when every part earns its place, such as a full recipe or a walkthrough people want to finish.

Check **Analytics → Engagement** in YouTube Studio for your own Shorts. If viewers drop off early, cut the video shorter rather than making the intro longer.

## Posting the same video to TikTok and Reels too

A Short under 3 minutes also fits TikTok and Instagram Reels, so one export can go to all three. See the full [TikTok vs Reels vs Shorts specs](/guides/tiktok-reels-shorts-video-specs), or drop your file into the free [video spec checker](/tools/video-spec-checker) to see which platforms it passes.
`,
  faq: [
    {
      question: 'Can YouTube Shorts be longer than 60 seconds?',
      answer:
        'Yes. Since October 15, 2024, square or vertical videos up to 3 minutes long are treated as Shorts.',
    },
    {
      question: 'Do I need #Shorts in the title?',
      answer:
        'No. YouTube classifies a video as a Short from its length and shape. The hashtag is optional.',
    },
    {
      question: 'What is the minimum length of a YouTube Short?',
      answer:
        'YouTube does not publish a minimum. Very short clips upload fine, but a few seconds is rarely enough for a viewer to get anything from it.',
    },
  ],
  sources: [
    {
      label: 'YouTube Help: Shorts up to 3 minutes',
      url: 'https://support.google.com/youtube/answer/15424877',
    },
    {
      label: 'YouTube Help: upload YouTube Shorts',
      url: 'https://support.google.com/youtube/answer/12779649',
    },
  ],
};
