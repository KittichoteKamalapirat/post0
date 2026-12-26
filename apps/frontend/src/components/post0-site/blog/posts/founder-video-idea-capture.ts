import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const founderVideoIdeaCapture: Post0BlogPost = {
  slug: 'founder-video-idea-capture',
  title: 'A Low-Effort Video Idea System for Busy Founders',
  description:
    'Capture useful founder video ideas during normal work with a five-field note, a privacy filter, and a weekly selection routine tied to customer questions.',
  keyword: 'founder content ideas',
  publishAt: '2027-04-14T14:00:00Z',
  answer:
    "Capture video ideas in a single note as they happen, using five fields: the customer task, the moment it came up, what you'd show, what you'd say in one line, and anything to keep private. It takes about 30 seconds each. Review the list for 15 minutes once a week, and turn the top 2 into filming tasks with a date.",
  shareLine: 'Five fields, 30 seconds, review weekly.',
  body: `
## Capture moments about a customer task

The best founder videos start from a real moment: a support question, a sales call, a bug you just fixed. Write it down then, not on Friday when you've forgotten the details.

| Moment | Video idea |
|---|---|
| A customer asks how to undo a scheduled post | "How to undo a scheduled post in 10 seconds" |
| A sales call where someone didn't get the pricing | "What the free plan includes, in 30 seconds" |
| You fix a bug that annoyed users | "We fixed the thing that logged you out" |

## Use a five-field note

| Field | Example |
|---|---|
| Customer task | Undo a scheduled post |
| When it came up | Support email, March 14 |
| What to show | Calendar, click the post, Delete |
| One line | "You can undo any scheduled post until it goes out." |
| Keep private | The customer's name and account |

Keep it in one place: a notes app, a sheet or an issue tracker. Not in 4 places.

## Keep private material out

Write the idea in your own words. Don't paste customer emails, names, screenshots of their accounts, or internal numbers into the note. When you film, recreate it in a demo account.

## Review once a week

Every week, spend 15 minutes on the list:

1. Delete ideas that no longer apply.
2. Merge duplicates. Three notes on the same question means it's important.
3. Pick the top 2 to film this week.

## Turn the note into a task

Move the 2 picks into your task list with a date: "Film undo video, Thursday 4 PM, 20 minutes." Use the [SaaS demo video script](/blog/saas-demo-video-script) when you film. An idea without a date usually stays an idea.
`,
  faq: [
    {
      question: 'Where should founders keep video ideas?',
      answer:
        'In one place you already open daily: a notes app, a sheet or your task tracker. Not spread across several.',
    },
    {
      question: 'How many video ideas do I need?',
      answer:
        'Enough to film 2 a week. A list of 10 to 20 fresh ideas is plenty.',
    },
    {
      question: 'What makes a good founder video idea?',
      answer:
        'A real customer task or question, recent enough that you remember the details.',
    },
  ],
};
