import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const howToSchedulePostsOnX: Post0BlogPost = {
  slug: 'how-to-schedule-posts-on-x',
  title: 'How to Schedule Posts on X (Twitter) from Web or Phone',
  description:
    'On x.com, the calendar icon in the composer schedules a post up to 18 months ahead. Here is how, what the app can do, and when to use a scheduler.',
  keyword: 'how to schedule tweets',
  publishAt: '2026-12-22T14:00:00Z',
  answer:
    'On x.com, write your post, click the calendar icon in the composer, pick a date and time, then click Schedule. X allows up to 18 months ahead. Use a scheduler when you want the same post on Threads and LinkedIn too, or you cannot find scheduling in the X app.',
  shareLine: 'X’s built-in scheduler, and when to use an app.',
  body: `
## Option 1: schedule on x.com

1. Open **x.com** in a browser and click **Post**.
2. Write the post and add photos or a video.
3. Click the **calendar icon** under the text box.
4. Pick the date and time, then click **Confirm**.
5. Click **Schedule**.

To see scheduled posts, open the composer, click **Drafts** to open your unsent posts, then the **Scheduled** tab. From there you can edit or delete them.

## Can you schedule on the X app?

X has been rolling scheduling out in its phone apps in stages, so it may or may not be on yours. Update the app and look for the calendar icon in the composer. If it is missing, open x.com in your phone’s browser and schedule there.

## Option 2: a scheduling app

Use an app when you want to:

- post the **same update to Threads, LinkedIn and Facebook**, each with text that fits,
- schedule from a **phone app** that already supports it,
- see **every channel in one calendar**, or
- **ask ChatGPT or Claude** to schedule the post.

Pick one that posts through X’s **official API**, so you sign in with X and the app never sees your password. [Post0’s X scheduler](/schedule/x) posts with up to four photos or one video and sends the same post to [Threads](/schedule/threads) and [LinkedIn](/schedule/linkedin) at once. It publishes single posts, not threads of replies.

## Which should you use?

| You want | Use |
|---|---|
| X only, from a computer | x.com’s scheduler |
| Threads of several replies | X’s own composer or X Pro |
| The same post on X, Threads and LinkedIn | A cross-posting scheduler |
| To schedule from ChatGPT or Claude | A scheduler with an MCP connector |

## One post, three platforms

X’s standard limit is 280 characters, Threads allows 500 and LinkedIn 3,000. Write the short X version first: if it says the point in 280 characters, the longer versions only need context added, not a rewrite. If you post the same video, upload the original file to each platform instead of sharing a link to the X post.
`,
  faq: [
    {
      question: 'How far ahead can you schedule a post on X?',
      answer: 'Up to 18 months ahead on x.com.',
    },
    {
      question: 'Can you schedule a thread on X?',
      answer:
        'Not with the basic x.com scheduler. X Pro and some third-party tools can schedule threads.',
    },
    {
      question: 'Is scheduling posts on X free?',
      answer: 'Yes. Scheduling on x.com is free for every account.',
    },
  ],
  sources: [
    {
      label: 'Buffer: Can you schedule tweets? (web, mobile and threads)',
      url: 'https://buffer.com/resources/schedule-retweets/',
    },
    {
      label: 'Sked Social: How to schedule posts on X in 2026',
      url: 'https://skedsocial.com/blog/schedule-x-twitter-posts',
    },
    { label: 'X Developer Platform: X API', url: 'https://docs.x.com/x-api/introduction' },
  ],
};
