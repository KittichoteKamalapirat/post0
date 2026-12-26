import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const portfolioCaseStudyVideo: Post0BlogPost = {
  slug: 'portfolio-case-study-video',
  title: 'How to Turn a Portfolio Project into a Short Case Study Video',
  description:
    'Explain a freelance project with the brief, constraint, decision, and deliverable, while keeping client permissions and outcome claims accurate.',
  keyword: 'portfolio case study video',
  publishAt: '2027-03-12T14:00:00Z',
  answer:
    "Pick one decision from the project, then tell it in four parts in about 60 seconds: the problem (10 s), what you tried and chose (20 s), what you delivered (20 s), and what changed, with a number if the client shares one (10 s). Get written permission first. Keep what you delivered separate from results you can't prove.",
  shareLine: 'Problem, choice, delivery, result. About 60 seconds.',
  body: `
## Choose one story from the project

A project has dozens of decisions. A case study video has room for one. Pick the one a future client would face too: "The menu was too long to read on a phone, so we cut it from 40 items to 12 on the first screen."

## Use this four-part script

| Part | Seconds | Example (a cafe website) |
|---|---|---|
| 1. The problem | 10 | "Most orders came from phones, but the menu took 6 scrolls to read." |
| 2. The choice | 20 | "We tested two layouts. Tabs by meal time won, because people knew when they'd visit." |
| 3. What you delivered | 20 | Screen recording of the new menu, scrolling on a phone |
| 4. What changed | 10 | "Online orders up 18% in the first month, per the cafe's own numbers." (example) |

The 18% is an example. Use a real figure only if the client gave it to you and agreed to share it.

## Get permission and give credit

- Ask in writing before you post: "Can I share a 60-second video about the menu redesign?"
- Ask which details are off limits: prices, staff names, revenue.
- Credit everyone who worked on it, on screen or in the caption.
- If you can't get permission, use a [made-up brief](/blog/social-media-for-freelancers) instead.

## Keep delivery separate from results

| What you can say | What needs proof |
|---|---|
| "We redesigned the menu in 3 weeks." | "Orders went up 18%." |
| "The menu fits on one phone screen." | "Customers love it." |

Delivery is a fact you control. Results depend on the client, the season and luck. Say where a number came from.

## Make the result visible

Show it, don't describe it. A side-by-side of before and after on the same phone, at the same zoom, is worth more than a sentence about it.
`,
  faq: [
    {
      question: 'Do I need client permission for a case study video?',
      answer:
        "Yes, in writing, and ask what's off limits. Many clients agree once the project has launched.",
    },
    {
      question: "What if I don't have results numbers?",
      answer:
        'Show what you delivered and how it works. A clear before and after is enough without a percentage.',
    },
    {
      question: 'How long should a case study video be?',
      answer:
        'About 60 seconds for social media. A longer version can go on your portfolio page.',
    },
  ],
};
