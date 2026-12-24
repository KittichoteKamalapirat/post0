import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const podcastGuestPromotionKit: Post0BlogPost = {
  slug: 'podcast-guest-promotion-kit',
  title: 'What to Put in a Podcast Guest Promotion Kit',
  description:
    'Create a useful guest promotion kit with approved video files, accurate captions, episode links, credit details, and a copyable handoff message.',
  keyword: 'podcast guest promotion',
  publishAt: '2027-02-10T14:00:00Z',
  answer:
    'Send each guest one short kit at least 2 days before release: 1 to 2 approved clips, a one-line context, a suggested caption, the episode link, the correct credits and handles, the release time, and a note on what they may edit. Make sharing optional. On Instagram, invite them as a collaborator, so one post shows on both profiles and the views and likes are shared.',
  shareLine: 'One clear kit, sent 2 days early, sharing optional.',
  body: `
## Send less, and make it ready to post

A folder of 12 clips and 3 logo files gets ignored. Two approved clips and a caption they can paste get posted. Pick the moments that make the guest look good and stand on their own. See [podcast clips for social media](/blog/podcast-clips-for-social-media) for how to choose them.

## What goes in the kit

| Item | Example | Why |
|---|---|---|
| 1 to 2 approved clips | ep42-clip01-approved.mp4, 1080 × 1920, under 3 minutes | No doubt about which version to use |
| One-line context | "Maya explains how she priced her first course" | Explains the clip without re-listening |
| Suggested caption | 2 to 3 sentences plus the episode link | A starting point they can change |
| Episode link | One link that works in every podcast app | A reliable place to send viewers |
| Credits and handles | @guesthandle, and the show @yourshow | Prevents misspelled tags |
| Release time | Tuesday 14:00 UTC (21:00 Bangkok) | Avoids posting before the episode is out |
| Usage note | "Fine to trim. Ask first before using it in ads." | Sets the rules once |

## Use Instagram collab posts

Instead of asking the guest to repost, invite them as a collaborator on your Reel. Once they accept, the same post appears on both profiles, and the views, likes and comments are shared. You can add up to 5 collaborators to one post. TikTok and YouTube have no exact equivalent, so send the file for those.

## The handoff message

Keep it short enough to read on a phone:

"Hi Maya, the episode goes live Tuesday at 14:00 UTC. Here are 2 clips and a caption if you'd like to share (totally optional): [link]. I'll also invite you as a collaborator on the Instagram Reel. Thanks again!"

## Agree on review before you record

Tell the guest in the booking email whether they'll see clips before release, and how long they have to reply (48 hours is common). Agreeing early stops a last-minute request to pull a clip after it's scheduled.

## Keep a simple log

| Clip | Sent | Guest reviewed | Posted by show | Posted by guest |
|---|---|---|---|---|
| ep42-clip01 | Sun | Yes, Mon | Tue 14:00 | Tue 18:30 (collab) |
| ep42-clip02 | Sun | No reply | Thu 14:00 | Not yet |

Your release plan should work even if the guest never posts.
`,
  faq: [
    {
      question: 'Should guests be required to share the episode?',
      answer:
        'No. Make it easy and optional, unless your agreement says otherwise. Your own posts should carry the release.',
    },
    {
      question: 'How early should I send the kit?',
      answer:
        'At least 2 days before release, with the exact release time. Earlier if you want the guest to review the clips first.',
    },
    {
      question: 'Can a guest edit the clip?',
      answer:
        'Say so in the usage note. Most shows allow trimming and new captions, but ask to be asked before the clip is used in paid ads.',
    },
  ],
  sources: [
    {
      label: 'Buffer: how to use Instagram collab posts',
      url: 'https://buffer.com/resources/instagram-collab-post/',
    },
  ],
};
