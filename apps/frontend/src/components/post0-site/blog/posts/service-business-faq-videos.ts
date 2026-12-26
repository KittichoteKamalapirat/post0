import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const serviceBusinessFaqVideos: Post0BlogPost = {
  slug: 'service-business-faq-videos',
  title: 'FAQ Videos That Help People Decide Whether to Hire You',
  description:
    'Choose useful service-business FAQ videos with examples about process, preparation, timing, scope, and deliverables, plus a clear script for each answer.',
  keyword: 'service business faq',
  publishAt: '2027-03-24T14:00:00Z',
  answer:
    "Pick the six questions people ask before hiring you, answer each in a 30 to 45 second video, and open with the direct answer in the first sentence. Price, timeline, what's included, what you need from the client, what happens if it goes wrong, and who it's not for cover most service businesses. Keep facts that change, like prices, on one page and point the videos there.",
  shareLine: 'Six questions, direct answers, changing facts in one place.',
  body: `
## Choose questions that affect the decision

A good FAQ video answers something that changes whether someone gets in touch. Check your last 20 enquiries: which questions came up before they booked, or before they went quiet?

## Six questions worth answering

| Question | What a direct answer sounds like (example: a bookkeeper) |
|---|---|
| 1. How much does it cost? | "Most clients pay $300 to $600 a month, depending on how many transactions you have." (example) |
| 2. How long does it take? | "Setup takes 2 weeks. After that, your books are done by the 10th of each month." |
| 3. What's included? | "Bank reconciliation, monthly reports, and one call a quarter. Tax filing is separate." |
| 4. What do you need from me? | "Read access to your bank and 15 minutes a month to answer questions." |
| 5. What if something goes wrong? | "If I make a mistake, I fix it at no charge." |
| 6. Who is it not for? | "If you have more than 500 transactions a month, you'll need a bigger firm." |

The prices are examples. Use your own ranges.

## Write a direct answer

Open with the answer, not a story. "It's $300 to $600 a month" in the first 5 seconds, then the reasons. A viewer who has to wait 20 seconds for a price assumes it's high.

| Seconds | Part |
|---|---|
| 0 to 5 | The direct answer |
| 5 to 30 | What it depends on, with one example |
| 30 to 40 | Where to find the details, or how to ask |

## Keep changing facts in one place

Videos stay online for years. Say "prices on my site" rather than an exact figure if your prices change often, or put the date on screen. Keep the current answers on one FAQ page, and update it first.

## Use the questions to improve the service

If the same question keeps coming up, the website may not be answering it. A video can, and so can a clearer sentence on the booking page. For showing past work, use a [portfolio case study video](/blog/portfolio-case-study-video).
`,
  faq: [
    {
      question: 'Should I put prices in videos?',
      answer:
        'A range helps people decide. If prices change often, say "see current prices on my site" or show the date on screen.',
    },
    {
      question: 'How long should an FAQ video be?',
      answer:
        '30 to 45 seconds: the direct answer first, then what it depends on, then where to find details.',
    },
    {
      question: 'Which question should I answer first?',
      answer:
        'The one that comes up most often before people book, which is usually price or timeline.',
    },
  ],
};
