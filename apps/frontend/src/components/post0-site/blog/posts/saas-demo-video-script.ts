import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const saasDemoVideoScript: Post0BlogPost = {
  slug: 'saas-demo-video-script',
  title: 'A SaaS Demo Video Script That Shows One Completed Task',
  description:
    'Write a short SaaS demo around a single user task with a sample script, clean test-data checklist, and an honest review of prerequisites and limits.',
  keyword: 'saas demo video',
  publishAt: '2027-02-12T14:00:00Z',
  answer:
    "Script a SaaS demo around one task a user finishes, start to end, in 30 to 90 seconds. Show the problem in 5 seconds, then the task in real time on the real product, then the result. Record in a clean demo workspace with made-up data. In Wyzowl's 2027 survey, 75% of people said they had bought or downloaded an app after watching a demo video.",
  shareLine: 'One task, real product, start to finish.',
  body: `
## Pick a task small enough to finish on camera

"Here's our dashboard" isn't a task. "Post one video to 3 TikTok accounts at 9 AM tomorrow" is. A good demo task has a clear start, a clear end, and fits in under 90 seconds of real use. If it needs settings changed first, do that before you record and say so.

## Copy this script

| Part | Seconds | What's on screen | What you say |
|---|---|---|---|
| 1. Problem | 5 | The old way: 3 apps open side by side | "Posting one video to 3 accounts used to mean 3 uploads." |
| 2. Start | 5 | The product's start screen | "Here's the same job in [product]." |
| 3. Task | 30 to 60 | Every click, in real time | Narrate only what's not obvious: "This step picks the accounts." |
| 4. Result | 5 to 10 | The finished thing: the scheduled posts | "Three posts, one upload, scheduled." |
| 5. Next step | 5 | The URL or the in-app button | "Free for 5 videos a month. Link below." |

Total: about 50 to 85 seconds. Under 3 minutes, one file fits TikTok, Reels and YouTube Shorts.

## Record a clean environment

- Use a demo account with made-up names, like "Acme Bakery", never customer data.
- Hide bookmarks, notifications and other tabs. Turn on Do Not Disturb.
- Set the browser to 100% zoom, and record at 1080 × 1920 for vertical, or crop a 1920 × 1080 recording around the active area.
- Clear test data from earlier takes, so the screen matches the story.

## Keep the words tied to the screen

Say what the viewer is looking at, as it happens. If you describe a step that isn't on screen yet, viewers lose their place. Put key labels as on-screen text too, for people watching muted.

## Check the promise against the product

Before posting, watch the video and ask:
- Does every feature shown work for a new user today, on the plan you mention?
- Is anything sped up? If so, say "sped up" on screen.
- Is anything in beta? Label it.

Wyzowl's 2027 survey found 51% of businesses now make product demos. The ones people trust show the real product, at real speed. For the bigger picture, see [founder-led video marketing](/blog/founder-led-video-marketing).
`,
  faq: [
    {
      question: 'How long should a SaaS demo video be?',
      answer:
        '30 to 90 seconds for one task on social media. Keep it under 3 minutes so it fits YouTube Shorts. A full product tour belongs on your site or YouTube as a longer video.',
    },
    {
      question: 'Should I speed up the recording?',
      answer:
        'Only for waiting time, like an upload bar, and say "sped up" on screen. Speeding up clicks hides how long the task really takes.',
    },
    {
      question: 'Can I use mockups instead of the real product?',
      answer:
        'Not for a demo. A mockup is fine for a "coming soon" teaser if it\'s labelled as one. A demo should show what a user gets today.',
    },
  ],
  sources: [
    {
      label: 'Wyzowl: video marketing statistics 2027',
      url: 'https://wyzowl.com/video-marketing-statistics/',
    },
  ],
};
