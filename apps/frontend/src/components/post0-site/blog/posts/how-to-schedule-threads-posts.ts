import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const howToScheduleThreadsPosts: Post0BlogPost = {
  slug: 'how-to-schedule-threads-posts',
  title: 'How to Schedule Threads Posts in the App or on the Web',
  description:
    'Threads can schedule posts from its own composer. Here is how, where scheduled posts live, and when a scheduler that also posts to X and Instagram helps.',
  keyword: 'how to schedule threads posts',
  publishAt: '2026-12-24T14:00:00Z',
  answer:
    'In Threads, write your post, tap the three-dot menu in the composer, choose Schedule and pick a date and time. Scheduled posts wait in your drafts until they go out. Use a scheduler when you post the same update to X, Instagram or LinkedIn too.',
  shareLine: 'Threads’ built-in scheduler, and when to use an app.',
  body: `
## Option 1: Threads’ own scheduler

1. Open Threads in the app or at threads.com and start a new post.
2. Write the text and add photos or a video.
3. Tap the **three-dot menu** in the composer and choose **Schedule**.
4. Pick the date and time and confirm.

Your scheduled posts sit in **Drafts** until they publish. Open a draft to change the time or delete it.

What it does not do:

- It cannot schedule **replies**, so you cannot queue a chain of posts.
- It only posts to Threads.

Press coverage put the scheduling window at up to 75 days ahead when the feature launched. Meta has not published a limit, so check the date picker if you plan far ahead.

## Option 2: a scheduling app

Use an app when you want to:

- send the **same post to X, Instagram and LinkedIn**,
- see **every channel in one calendar**, or
- **ask ChatGPT or Claude** to schedule it.

Pick one that uses Meta’s **official Threads API**. [Post0’s Threads scheduler](/schedule/threads) posts text, photos and video to Threads and the same post to [X](/schedule/x), [Instagram](/schedule/instagram) and [LinkedIn](/schedule/linkedin) in one step.

**A rule change to know about:** from **22 March 2027**, Meta only lets **public** profiles of people aged **18 or over** use apps that connect through the Threads API. Private and under-18 profiles will be disconnected from every scheduling app. If your profile is private, make it public before then or use Threads’ own scheduler.

## Which should you use?

| You want | Use |
|---|---|
| Threads only, a few posts a week | Threads’ scheduler |
| A chain of replies | Post it live; replies cannot be scheduled |
| The same post on Threads, X and LinkedIn | A cross-posting scheduler |
| Your Reels on Threads too | A scheduler that posts video to both |

## Writing for Threads when you also post on X

Threads allows 500 characters and X 280 on a standard account. Threads readers reply more to questions and opinions than to announcements, so end with a question when it fits. Keep links out of the first post if you can and add them in a reply, where they do not crowd the point.
`,
  faq: [
    {
      question: 'Can you schedule posts on Threads?',
      answer: 'Yes. Use the three-dot menu in the composer and choose Schedule.',
    },
    {
      question: 'Where are scheduled Threads posts?',
      answer: 'In your Drafts, until they publish.',
    },
    {
      question: 'Can you schedule a reply on Threads?',
      answer: 'No. Threads only schedules new posts, not replies.',
    },
  ],
  sources: [
    {
      label: 'MacRumors: Threads now lets you schedule posts',
      url: 'https://www.macrumors.com/2025/01/24/threads-now-lets-you-schedule-posts',
    },
    {
      label: 'Sked Social: How to schedule Threads posts in 2026',
      url: 'https://skedsocial.com/blog/schedule-threads-posts',
    },
    { label: 'Meta for Developers: Threads API', url: 'https://developers.facebook.com/docs/threads' },
    {
      label: 'Meta for Developers: Threads changelog (22 December 2026)',
      url: 'https://developers.facebook.com/documentation/threads/changelog',
    },
  ],
};
