import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const freelancerContentMonthlyReview: Post0BlogPost = {
  slug: 'freelancer-content-monthly-review',
  title: "A Freelancer's Monthly Content Review for Better-Fit Inquiries",
  description:
    'Review freelancer videos by service clarity, audience fit, inquiry quality, reusable evidence, and production effort with a simple monthly decision table.',
  keyword: 'freelance marketing strategy',
  publishAt: '2027-05-24T14:00:00Z',
  answer:
    'Once a month, group your videos by job (show work, answer a question, invite inquiries), and count what each group brought in: inquiries, and how many fit your service and budget. If the same misunderstanding shows up twice, fix the call to action or FAQ that caused it. Keep formats that are quick to make, and plan next month around the group that brought the best-fit inquiries.',
  shareLine: 'Count fit, not just inquiries.',
  body: `
## Group videos by their job

| Job | Examples |
|---|---|
| Show the work | Case studies, before-and-afters, process clips |
| Answer a question | FAQ videos, client questions, how-tos |
| Invite inquiries | Availability posts, "booking for June" |

## Use this monthly table

| Group | Videos | Inquiries | Good fit | Main reason for misfit | Minutes per video |
|---|---|---|---|---|---|
| Show the work | 4 | 6 | 2 | Budget too low | 90 |
| Answer a question | 3 | 4 | 3 | None | 40 |
| Invite inquiries | 1 | 5 | 1 | Wrong service | 20 |

All numbers are examples. In this month, question-answer videos brought fewer inquiries than the others, but most of them fit, and took the least time to make.

## Look for the same confusion twice

| Repeated misfit | Likely cause | Fix |
|---|---|---|
| Budget too low, twice | No starting price shown | Add "from $X" to the [inquiry call to action](/blog/creative-service-inquiry-call-to-action) |
| Asked for a service you don't offer | Videos show something you won't sell | Say "I don't do X" in the caption |
| Wanted it next week | No timeline shown | Say when you're booking |

## Keep formats you can make

A format that brings one good client a month but takes 6 hours a video may not be worth it next to one that takes 40 minutes. Note minutes per video every month.

## Plan a practical next month

| Decide | Example |
|---|---|
| Main group | Answer a question: 4 videos |
| Supporting | Show the work: 2 videos |
| One fix | Add a starting price to every invite post |

Pull questions from your [service FAQ videos](/blog/service-business-faq-videos) list to fill the main group.
`,
  faq: [
    {
      question: 'What should freelancers track from social media?',
      answer:
        'Inquiries, how many fit your service and budget, the reason for misfits, and how long each video took.',
    },
    {
      question: "Why do I get inquiries that don't fit?",
      answer:
        "Usually because the price, the timeline or the service isn't clear. Look for the same reason twice and fix that.",
    },
    {
      question: 'How many videos should a freelancer review a month?',
      answer:
        "All of them. At 2 a week that's about 8, which takes 30 to 45 minutes.",
    },
  ],
};
