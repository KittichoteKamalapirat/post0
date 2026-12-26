import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const founderContentReviewRoutine: Post0BlogPost = {
  slug: 'founder-content-review-routine',
  title: 'A Monthly Founder Content Review That Leads to Better Decisions',
  description:
    'Review founder videos by audience fit, product accuracy, useful inquiries, and production effort, with a monthly table and a clear decision process.',
  keyword: 'founder content strategy',
  publishAt: '2027-05-21T14:00:00Z',
  answer:
    "Once a month, spend 45 minutes reviewing the last month's videos against the job each one had: explain a feature, answer an objection, or show the founder's thinking. Check accuracy first (is anything now out of date?), then results. Look for the same confusion showing up twice, and choose a smaller next month: 2 video types, 8 videos, one thing to change.",
  shareLine: 'Accuracy first, then results, then a smaller next month.',
  body: `
## Start with each video's purpose

A video that was meant to explain a feature should be judged on whether people understood the feature, not on views. Write each video's job before looking at numbers.

## Use this review table

| Video | Job | Still accurate? | Result | Signal |
|---|---|---|---|---|
| Undo a scheduled post | Feature how-to | Yes | 12 support tickets on it, down from 20 | Keep |
| Why we're free for 5 videos | Pricing objection | Price changed, needs update | 40 clicks to pricing | Re-record |
| What I learned from 100 users | Founder story | Yes | 3 replies from potential users | Keep the format |
| New calendar view | Feature launch | Button moved since | Comments asking where it is | Re-record |

All numbers are examples.

## Look for repeated mismatches

One confused comment is noise. The same confusion in 2 videos is a pattern:

- People asking "is this AI?" twice means the product description is unclear.
- Two how-to videos with comments asking "where's that button?" means the demo account doesn't match what users see.

Write the pattern down. It's often a product or website fix, not a video fix.

## Check accuracy before performance

Old videos keep getting watched. Before you look at results, check each one against today's product:

1. Prices and plans.
2. Button names and where they are.
3. Features that changed or were removed.

Re-record or delete any that are wrong. Use the [screen recording checklist](/blog/screen-recording-product-demo-checklist) for re-records.

## Choose a smaller, clearer next month

| Decide | Example |
|---|---|
| 2 video types to focus on | Feature how-tos and objection answers |
| How many | 8 videos, 2 a week |
| One thing to change | Show the button's location on screen |

Feed the month's best ideas from your [idea capture list](/blog/founder-video-idea-capture) into those 8 slots.
`,
  faq: [
    {
      question: 'How long should a monthly content review take?',
      answer:
        "About 45 minutes for a month of videos, if you write each video's job down when you post it.",
    },
    {
      question: 'What should founders check first?',
      answer:
        'Accuracy: prices, button names and features that changed. A wrong video does more harm than a low-view one.',
    },
    {
      question: 'How many videos should a founder post a month?',
      answer:
        'Eight, about 2 a week, is a sustainable start alongside running the company.',
    },
  ],
};
