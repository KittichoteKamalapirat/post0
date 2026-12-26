import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const sponsoredVideoPublishingChecklist: Post0BlogPost = {
  slug: 'sponsored-video-publishing-checklist',
  title: 'A Sponsored Video Publishing Checklist for Solo Creators',
  description:
    'Review a sponsored short video before publishing: claims, disclosure, music permissions, platform settings, caption accuracy, and campaign records.',
  keyword: 'sponsored content checklist',
  publishAt: '2027-03-17T14:00:00Z',
  answer:
    "Before a sponsored video goes live, check four things: every claim matches the brief and you can back it up, the disclosure is in the video itself (said and shown), the platform's paid-partnership setting is on, and the usage rights cover every app you post to. After posting, check the live version within an hour. The FTC says a video disclosure should be in the video, not just the description.",
  shareLine: 'Claims, disclosure, settings, rights. Then check it live.',
  body: `
## Keep the brief and the final video together

Save the brief, the approved script and the final file in one folder, named with the brand and the date. If someone asks later what was agreed, it's in one place.

## Check the claims

| Check | Example |
|---|---|
| Every claim is in the brief, or approved in writing | "Lasts 12 hours" is in the brief |
| You can back up what you say from your own use | "I used it for 3 weeks" is true |
| No health, money or results claim you can't prove | Not "it cured my acne" |
| Prices and offer dates are correct | "20% off until March 31" |

## Check the disclosure and settings

The FTC's guide for influencers says the disclosure should be in the video, not just the description, and works best both said and shown. Use clear words like "ad" or "sponsored". It also says not to rely only on a platform's tool.

| Where | What to do |
|---|---|
| In the video | Say "This is a paid partnership with [brand]" and show "Ad" on screen in the first seconds |
| Caption | Start with "Ad" or "#ad", not hidden in a list of hashtags |
| TikTok | Turn on the branded content setting |
| Instagram | Add the paid partnership label |
| YouTube | Tick the paid promotion box, which adds a disclosure label |

## Check rights for each app

The brief may cover TikTok only. Before posting the same file to Reels and Shorts, check the contract says so. Check music too: a track licensed for one app may not be cleared for another, or for a brand's ad.

## Check the live version

Within an hour of posting, open each app on your phone, logged out if you can:

- The disclosure label shows.
- The caption's first line shows "Ad" before the "more" cut.
- The link or code works.

Plan sponsored posts as fixed slots on your [content calendar](/blog/solo-creator-content-calendar), so the checks have time.
`,
  faq: [
    {
      question: 'Is #ad in the caption enough?',
      answer:
        "Not on its own. The FTC says the disclosure should be in the video itself, and it's clearest both said and shown.",
    },
    {
      question: 'Can I post a sponsored video on every app?',
      answer:
        'Only if the contract covers each one. Check usage rights and music rights per app.',
    },
    {
      question: "Do I need the platform's paid partnership setting?",
      answer:
        'Turn it on. The FTC says not to rely on it alone, so keep your own disclosure too.',
    },
  ],
  sources: [
    {
      label: 'FTC: Disclosures 101 for social media influencers',
      url: 'https://www.ftc.gov/business-guidance/resources/disclosures-101-social-media-influencers',
    },
    {
      label: 'YouTube Help: add branded content disclosure labels',
      url: 'https://support.google.com/youtube/answer/154235',
    },
  ],
};
