import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const podcastClipsForSocialMedia: Post0BlogPost = {
  slug: 'podcast-clips-for-social-media',
  title: 'How to Choose Podcast Clips That Work Without the Full Episode',
  description:
    'Select podcast clips with a complete idea, enough context, and a clear payoff, using a scoring worksheet and an example of a stronger excerpt.',
  keyword: 'podcast clips',
  publishAt: '2026-12-23T04:50:00Z',
  answer:
    'Pick a moment that answers one question from start to finish, so someone who never heard the episode understands it. Keep it under 3 minutes so it fits TikTok, Reels and Shorts. Add one line of on-screen context, burn in captions, and end right after the payoff.',
  shareLine: 'One complete answer, under 3 minutes, captioned.',
  body: `
## What makes a moment clip-worthy

A loud or surprising line catches attention, but it often makes a weak clip. It may depend on a question the viewer never hears, or on a caveat that comes 5 minutes later. A good clip holds four things, even if some are just one sentence each:

1. **The question:** what the speaker is answering.
2. **The answer:** the point itself.
3. **An example:** a number, a story or a specific detail.
4. **The ending:** the conclusion, or the caveat that keeps it accurate.

## Score each candidate

| Check | Pass if | Example fail |
|---|---|---|
| Context | A stranger can name the topic from the clip alone | "So that's why we stopped doing it" with no "it" |
| Complete | It reaches an answer | It cuts off before the advice |
| Specific | It includes a number, a name or a concrete step | "You just have to be consistent" |
| Accurate | Every caveat the speaker gave is still in | A "sometimes" removed to make it punchier |
| Cleared | The guest agreed to clips, and any music or images are yours to use | A song playing in the background |

A clip that fails Accurate or Cleared is out, even if everything else is great.

## Fit the platforms

| | TikTok | Instagram Reels | YouTube Shorts |
|---|---|---|---|
| Longest clip that fits everywhere | 3 minutes | 3 minutes | 3 minutes |
| Frame | 1080 × 1920 (9:16) | 1080 × 1920 | 1080 × 1920 |
| Text with the clip | Caption up to 2,200 characters | Caption, up to 5 hashtags | Title up to 100 characters |

TikTok and Reels allow longer videos, but Shorts stop at 3 minutes. Keeping each clip under 3 minutes lets you post the same file everywhere. See [video lengths for each app](/blog/how-long-can-youtube-shorts-be).

**Captions are not optional.** In a 2019 survey of 5,616 US adults by Verizon Media and Publicis, 69% said they watch video with the sound off in public. And 80% said they are more likely to finish a video that has captions. Check every name and technical term in auto-captions by hand.

## A worked example

From a 48-minute interview with a bakery owner:

- **Weak:** "I stopped doing everything myself." (0:12) It's dramatic, but nobody knows what she stopped doing.
- **Strong:** 31:40 to 33:05 (85 seconds). She says custom-cake emails took her about 6 hours a week. She moved them to an order form with fixed sizes and prices, and that cut the work to about 1 hour. She adds that it doesn't work for wedding cakes.
- **On-screen line:** "How a bakery owner cut custom-order admin from 6 hours to 1."

This is a made-up example to show the shape. It is not a customer story.

## Keep a record

Next to each export, save the source timestamp (31:40 to 33:05), the working title, and whether the guest needs to review it. That saves you from re-cutting the same moment, and from losing track of what was approved.

When the clips are ready, [schedule them across TikTok, Reels and Shorts](/guides/post-one-video-to-tiktok-instagram-youtube). Track how they do with [podcast clip metrics](/blog/podcast-clip-metrics).
`,
  faq: [
    {
      question: 'How long should a podcast clip be?',
      answer:
        'Long enough for one complete answer, and under 3 minutes so the same file fits YouTube Shorts as well as TikTok and Reels. Many strong clips land between 30 and 90 seconds, but cutting the payoff to hit a number defeats the point.',
    },
    {
      question: 'Should I pick the most controversial moment?',
      answer:
        'Only if it is also representative and complete. A provocative line without its context can misrepresent the guest and attract viewers who will never listen to the show.',
    },
    {
      question: "Do I need the guest's permission to post clips?",
      answer:
        'Agree on it before recording, ideally in your guest release. Many shows also send clips to the guest before posting, which helps them share it too.',
    },
  ],
  sources: [
    {
      label:
        '3Play Media: Verizon Media and Publicis find viewers want captions (2019)',
      url: 'https://www.3playmedia.com/blog/verizon-media-and-publicis-media-find-viewers-want-captions/',
    },
    {
      label: 'YouTube Help: Shorts up to 3 minutes',
      url: 'https://support.google.com/youtube/answer/15424877',
    },
    {
      label: 'TikTok Content Posting API: direct post reference',
      url: 'https://developers.tiktok.com/doc/content-posting-api-reference-direct-post',
    },
    {
      label: 'Meta: Instagram Platform content publishing',
      url: 'https://developers.facebook.com/docs/instagram-platform/content-publishing',
    },
  ],
};
