import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const youtubeShortsMonetization: Post0BlogPost = {
  slug: 'youtube-shorts-monetization',
  title: 'YouTube Shorts Monetization in 2027: Requirements and How Pay Works',
  description:
    'To earn from Shorts ads you need the YouTube Partner Program, and from February 1, 2027, 10 million qualified Shorts views every 90 days. What changes, and how the 45% share works.',
  keyword: 'youtube shorts monetization',
  publishAt: '2026-11-23T14:00:00Z',
  answer:
    'You earn from Shorts ads through the YouTube Partner Program: creators keep 45% of the Shorts revenue allocated to them. From February 1, 2027, you must also have 10 million qualified Shorts views in the last 90 days each month to earn from the Shorts Creator Pool. New channels joining with Shorts need 1,000 subscribers and 20 million Shorts views in 90 days.',
  shareLine: 'The 2027 rules: 10M views per 90 days, 45% share.',
  body: `
## The requirements

| To unlock | You need |
|---|---|
| Fan funding, Shopping, Creator Partnerships | 500 subscribers and 3,000 watch hours in 12 months, or 3 million Shorts views in 90 days |
| Joining YPP with Shorts (new rule from Feb 1, 2027) | 1,000 subscribers and 20 million qualified Shorts views in 90 days |
| Joining YPP with long-form (new rule from Feb 1, 2027) | 1,000 subscribers and 8,000 watch hours in 365 days |
| Earning from the Shorts Creator Pool each month (from Feb 1, 2027) | 10 million qualified Shorts views in the last 90 days |

Until February 1, 2027, the entry thresholds are 1,000 subscribers plus 4,000 watch hours in 12 months, or 10 million Shorts views in 90 days. Channels already in YPP keep their status.

## What changes on February 1, 2027

- **Creator Pool threshold.** You only earn a share of Shorts ad revenue in a month if you had 10 million qualified Shorts views in the previous 90 days. Missing it does not remove you from YPP and does not affect long-form earnings.
- **New entry thresholds** for channels not yet in YPP (above).
- **Targeted Shorts ads.** When an advertiser targets five or fewer channels, eligible creators get a direct 45% share of that ad’s net revenue.
- **Accept the new terms** in YouTube Studio by January 31, 2027, or monetization features stop on February 1.

## How Shorts pay is calculated

Ads run between Shorts in the feed, not on a single Short. Each month YouTube:

1. Pools the ad revenue from the Shorts feed in each country.
2. Takes out a share for music licensing when Shorts use music (half of a Short’s share with one track, more with two).
3. Splits the remaining Creator Pool among monetizing creators by their share of engaged views.
4. Pays you **45%** of what is allocated to you, whether or not you used music.

YouTube’s own example: a $90,000 pool, and a Short with 1% of engaged views is allocated $900, so the creator earns **$405**.

## What this means for smaller creators

Ten million views every 90 days is a high bar. If you are below it, fan funding (memberships, Super Thanks) and Shopping are still open at 500 subscribers, and long-form videos keep earning as before. Many creators also post the same Shorts to TikTok and Reels to build an audience in three places at once; see [how to post one video to all three](/guides/post-one-video-to-tiktok-instagram-youtube).
`,
  faq: [
    {
      question: 'How much does YouTube Shorts pay per 1,000 views?',
      answer:
        'YouTube does not set a fixed rate. Your share depends on ad revenue in the countries your viewers are in, music use, and your share of engaged views. Creators keep 45% of what is allocated to them.',
    },
    {
      question: 'Will I be removed from YPP if I miss 10 million Shorts views?',
      answer:
        'No. From February 1, 2027 you stop earning from the Shorts Creator Pool for that month, but you stay in YPP and keep other earnings.',
    },
  ],
  sources: [
    {
      label: 'YouTube Help: changes to the YouTube Partner Program',
      url: 'https://support.google.com/youtube/answer/12843009',
    },
    {
      label: 'YouTube Help: YouTube Partner Program overview and eligibility',
      url: 'https://support.google.com/youtube/answer/72851',
    },
    {
      label: 'YouTube Help: YouTube Shorts monetization policies',
      url: 'https://support.google.com/youtube/answer/12504220',
    },
  ],
};
