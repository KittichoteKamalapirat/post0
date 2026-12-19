import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const howToScheduleLinkedinPosts: Post0BlogPost = {
  slug: 'how-to-schedule-linkedin-posts',
  title: 'How to Schedule LinkedIn Posts (Free, Up to 3 Months Ahead)',
  description:
    'LinkedIn’s own composer schedules posts up to about three months ahead. Here is how, plus when a scheduler that also posts to X and Threads is worth it.',
  keyword: 'how to schedule linkedin posts',
  publishAt: '2026-12-18T18:00:00Z',
  answer:
    'In LinkedIn, start a post, click the clock icon next to Post, pick a date and time up to about three months ahead, and click Schedule. Use a scheduling app when you post the same update to X, Threads or Facebook too, or want every channel in one calendar.',
  shareLine: 'LinkedIn’s built-in scheduler, and when to use an app.',
  body: `
## Option 1: LinkedIn’s own scheduler

1. Click **Start a post** on your LinkedIn home page.
2. Write the post and add any images or video.
3. Click the **clock icon** next to the Post button.
4. Pick a date and time. LinkedIn allows from about an hour to three months ahead.
5. Click **Next**, check the post, then click **Schedule**.

To see, change or delete a scheduled post, open the composer again and click the clock icon, then **View all scheduled posts**.

A few limits to know:

- Scheduled posts are shown as a list, not a calendar.
- LinkedIn does not let you schedule some post types, such as event and job posts.
- It only posts to LinkedIn. If you share the same update on X or Threads, you copy it by hand.

## Option 2: a scheduling app

Use an app when you want to:

- write once and send the **same update to X, Threads and Facebook**, with shorter text where a platform needs it,
- see **every channel in one calendar**, or
- **ask ChatGPT or Claude** to draft and schedule the post for you.

Pick an app that uses LinkedIn’s **official API**. You sign in with LinkedIn’s own login, and the app never sees your password.

[Post0’s LinkedIn scheduler](/schedule/linkedin) publishes text, image and video posts to personal profiles and the same post to [X](/schedule/x), [Threads](/schedule/threads) and other channels at once. It does not support Company Pages yet.

## Which should you use?

| You want | Use |
|---|---|
| A few posts a month, LinkedIn only | LinkedIn’s built-in scheduler |
| The same post on LinkedIn, X and Threads | A cross-posting scheduler |
| A Company Page with approvals and reports | A team social media tool |
| To schedule from ChatGPT or Claude | A scheduler with an MCP connector |

## When to schedule LinkedIn posts

Most LinkedIn readers scroll on workdays. Start with weekday mornings in your audience’s time zone, then check your own post analytics after a month and move your slot to whatever worked. The best time for your audience beats any general chart.

## Adapting one post for LinkedIn, X and Threads

- **LinkedIn** allows 3,000 characters. Put the point in the first two lines, before “…see more”.
- **X** allows 280 characters on a standard account. Cut to the one sentence that matters and link if you need to.
- **Threads** allows 500 characters and reads like a casual reply. Drop the formal opener.

Writing the long version first and trimming is faster than writing three posts from scratch.
`,
  faq: [
    {
      question: 'How far in advance can you schedule a LinkedIn post?',
      answer:
        'LinkedIn’s own scheduler allows about three months ahead. A scheduling app can hold a post for longer and publish it at the time you pick.',
    },
    {
      question: 'Can you schedule LinkedIn posts on mobile?',
      answer:
        'LinkedIn has rolled scheduling out to its apps, but it can vary by device. If you do not see the clock icon in the app, schedule from a browser or use a scheduling app.',
    },
    {
      question: 'Do scheduled LinkedIn posts get less reach?',
      answer:
        'LinkedIn has not said so. A scheduled post is published as a normal post at the time you chose.',
    },
    {
      question: 'Can I edit a scheduled LinkedIn post?',
      answer:
        'You can reschedule or delete it from View all scheduled posts. To change the text, delete it and schedule it again.',
    },
  ],
  sources: [
    {
      label: 'Social Media Today: LinkedIn launches native post scheduling',
      url: 'https://www.socialmediatoday.com/news/LinkedIn-Launches-Native-Post-Scheduling-in-App/637428/',
    },
    {
      label: 'Buffer: How to schedule LinkedIn posts in 2026',
      url: 'https://buffer.com/resources/how-to-schedule-linkedin-posts/',
    },
    {
      label: 'Microsoft Learn: LinkedIn Posts API',
      url: 'https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api',
    },
  ],
};
