import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const postToMultipleTiktokAccounts: Post0BlogPost = {
  slug: 'post-to-multiple-tiktok-accounts',
  title: 'How to Post to Multiple TikTok Accounts at Once',
  description:
    'TikTok lets you switch between accounts but not post to several at once. Here is how to do it safely with one upload, and what to change per account.',
  keyword: 'post to multiple tiktok accounts',
  publishAt: '2027-01-07T14:00:00Z',
  answer:
    'The TikTok app posts to one account at a time. To post to several, connect each account to a scheduler that uses TikTok’s official API, upload the video once, pick the accounts, and give each its own caption. Vary the hook or edit per account rather than posting identical copies.',
  shareLine: 'One upload, several TikTok accounts, done safely.',
  body: `
## Why I run several accounts

I'm Shane, and I build Post0. I run separate accounts for cooking, tennis life and tennis lessons, because each one has a different audience. Someone who follows me for recipes did not ask for serve drills.

![Instagram account list showing piimanapp, kodokutennis, coachandy.app, kodokuthenx and 10threesaday](/post0/blog/instagram-accounts.webp 1079x950)

Those are some of mine on Instagram. On TikTok I do the same: Piiman for recipes, Kodoku Tennis for tennis life, and Coach Andy for serve lessons.

At first I posted to all of them by hand. Now I use Post0 for it myself.

Before you open a second account, ask if the audience is really different. If the same people would follow both, one account is less work.

## Option 1: switch accounts in the TikTok app

TikTok lets you add several accounts and switch between them from your profile. For each account you upload the video again, write the caption and post. It works for two accounts and a few videos a week. It gets slow fast.

## Option 2: one upload with a scheduler

1. Connect each TikTok account to a scheduler that uses **TikTok’s official Content Posting API**. You sign in to each account with TikTok’s own login.
2. Upload the video once.
3. Pick the accounts it should go to, and the time for each.
4. Write a **different caption** for each account, and set privacy and interaction options as TikTok requires.
5. Publish or schedule, then check the result for each account.

[Post0](/schedule/tiktok) does this from the web or the iPhone app, with as many TikTok accounts as you like on every plan, and can send the same video to Reels and Shorts in the same batch. Plans are not priced per account.

## Do identical videos on several accounts get punished?

TikTok has not published a rule about it, but its recommendation system favours original content, and accounts that look like copies of each other tend to get less reach. Make each upload different enough to count as its own post:

- **Change the hook**: a different first line of on-screen text, or a different first second.
- **Change the caption** and hashtags for that account’s audience.
- **Post at different times**, so the accounts are not identical in the feed.
- Where you can, **cut a different edit**: a shorter version, a different order, a different cover.

## Keep each account healthy

- Use each account like a person would: watch, like and reply in its niche, not only post.
- Do not buy followers or use automation that logs in with your password. Official API access is safe; password-sharing tools risk a ban.
- Make sure the email and phone on each account are yours, so you can recover it.

## A simple weekly routine

| Day | What to do |
|---|---|
| Monday | Film three to five videos in one session |
| Tuesday | Edit, and make a second hook for each |
| Wednesday | Schedule the week across every account |
| Friday | Check which hooks worked and reuse the format |

For filming in batches, see [how to batch film short videos](/blog/batch-film-short-videos).
`,
  faq: [
    {
      question: 'Can you post one TikTok to two accounts at the same time?',
      answer:
        'Not in the TikTok app. A scheduler using TikTok’s official API can publish one upload to several connected accounts.',
    },
    {
      question: 'How many TikTok accounts can you have?',
      answer:
        'TikTok lets you add several accounts to the app and switch between them. Each needs its own email or phone number.',
    },
    {
      question: 'Is it safe to use a scheduler for several TikTok accounts?',
      answer:
        'Yes, if it uses TikTok’s official API and its own sign-in. Avoid tools that ask for your TikTok password.',
    },
  ],
  sources: [
    {
      label: 'TikTok Content Posting API: direct post reference',
      url: 'https://developers.tiktok.com/doc/content-posting-api-reference-direct-post',
    },
    {
      label: 'TikTok Support: switch between accounts',
      url: 'https://support.tiktok.com/en/getting-started/setting-up-your-profile/switching-between-accounts',
    },
  ],
};
