import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const creatorVideoReviewScorecard: Post0BlogPost = {
  slug: 'creator-video-review-scorecard',
  title: 'A Simple Video Review Scorecard for Small Creators',
  description:
    'Review your last ten videos with a copyable scorecard that separates topic, opening, delivery, audience actions, and production effort.',
  keyword: 'social media content audit',
  publishAt: '2027-04-21T14:00:00Z',
  answer:
    "Review your last 10 videos of one type in a table with five scores: hook (did the first 3 seconds say what it's about), clarity, watch time compared with your average, the action it asked for, and how long it took to make. Pick one change for the next batch, and review again after 10 more. Compare videos of the same type and length only.",
  shareLine: 'Ten videos, five scores, one change.',
  body: `
## Choose a fair comparison set

Comparing a 15-second joke with a 90-second tutorial tells you nothing. Pick 10 recent videos that share:

- the same content pillar, from your [content pillars](/blog/content-pillars-for-solo-creators),
- a similar length (say 30 to 60 seconds),
- the same app.

## Copy the scorecard

| Score | Question | How to score |
|---|---|---|
| Hook | Do the first 3 seconds say what the video is about? | 0 no, 1 partly, 2 yes |
| Clarity | Would a new viewer follow it, muted? | 0, 1 or 2 |
| Watch time | Average view duration compared with your median | Above or below |
| Action | Clicks, saves or replies per 1,000 views | The number |
| Effort | Minutes to film and edit | The number |

## Walk through one example

| Video | Hook | Clarity | Watch time | Saves per 1,000 | Minutes |
|---|---|---|---|---|---|
| Desk light, 3 tips | 2 | 2 | Above | 14 | 45 |
| Cable tidy | 1 | 2 | Below | 6 | 60 |
| Monitor height | 2 | 1 | Above | 9 | 30 |
| Chair setup | 0 | 2 | Below | 3 | 50 |

All numbers are examples. In this set, the two videos with a hook score of 0 or 1 had below-median watch time. That points to one change: say the topic in the first 3 seconds.

## Pick one change

Choose one thing to change for the next 10 videos. If you change the hook, the length and the music at once, you won't know which helped.

## Repeat on a schedule you can keep

| Posting rate | Review every |
|---|---|
| 2 to 3 a week | Month |
| Daily | 2 weeks |
| Once a week | 2 to 3 months |

Each review takes about 30 minutes. Keep the old tables, so you can see if a change held.
`,
  faq: [
    {
      question: 'How many videos do I need to review?',
      answer:
        'About 10 of the same type. Fewer and one lucky video skews the result.',
    },
    {
      question: 'Which metric matters most?',
      answer:
        "It depends on the video's job. For teaching, saves and watch time. For sales, clicks. Views alone rarely tell you what to change.",
    },
    {
      question: 'How often should I review my videos?',
      answer:
        'Monthly if you post 2 or 3 times a week. Change one thing at a time.',
    },
  ],
};
