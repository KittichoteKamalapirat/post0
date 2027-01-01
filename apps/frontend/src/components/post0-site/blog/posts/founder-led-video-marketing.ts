import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const founderLedVideoMarketing: Post0BlogPost = {
  slug: 'founder-led-video-marketing',
  title: 'Founder-Led Video Marketing When You Are Also Building the Product',
  description:
    'Plan founder-led videos around customer problems, product demonstrations, and honest decisions, with a sustainable weekly workflow for an indie founder.',
  keyword: 'founder led marketing',
  publishAt: '2027-01-15T14:00:00Z',
  answer:
    "Explain the customer's problem, then show the real product handling it. Stick to 3 repeatable formats (problem, demo and decision story) and cap filming at one 90-minute block a week, so building time stays protected. Wyzowl's 2027 survey found 89% of people say a video has convinced them to buy, and 51% of businesses now make product demos.",
  shareLine: "Show the customer's problem, then the real product.",
  body: `
## Lead with the buyer's work, not your roadmap

"We shipped v2.3" means little to someone who hasn't bought yet. "Here's why exporting a client report took 14 clicks, and how it takes 3 now" shows them a problem they recognize and the product fixing it.

## What I do for my own app

I'm Shane. I build Post0, and also Piiman, a recipe and meal planner app. I used to film my own cooking for Piiman. Now most of its videos star the app's mascot, a green pepper who cooks, and they are made with AI.

1. I ask an AI assistant to make the still pictures with Nano Banana.
2. Kling, on Higgsfield, turns the stills into moving clips.
3. I check the result and ask for changes, many times.

One video takes about a day. A lot of that is waiting, and it takes many tries. It is still much less of my own time than cooking and filming.

![Piiman's Instagram page: AI mascot videos with 1,224 to 29.1K views above filmed food videos with 137 and 150 views](/post0/blog/piiman-instagram-grid.webp 1179x1567)

The pepper also gets more views than my real cooking. On Instagram, its smash burger reached 29.1K and most of the others passed 1,000, while two filmed food videos below them had 137 and 150. Not every pepper video works: one about an empty fridge had 124 views when I checked on 1 January 2027.

So you don't have to be on camera. Say in the caption that a video is AI-made, and use a real screen recording when you show what the app does.

## Three formats on repeat

| Format | Prompt | What to show | Example |
|---|---|---|---|
| Problem | What makes this task frustrating? | The real workflow, warts and all | Copying the same caption into 3 apps |
| Demo | How does the product handle it today? | The actual working screen, no mockups | One upload going to 3 accounts |
| Decision | Why did we choose this limit? | The tradeoff and who it serves | Why the free plan stops at 5 videos a month |

Three formats are enough. You never start from a blank page, and viewers learn what to expect.

## Why demos carry the most weight

In Wyzowl's 2027 survey, 98% of people had watched an explainer video to learn about a product, and 89% said a video had convinced them to buy. Among businesses, 51% made product demos, up from 39% the year before. A founder showing the real screen is the most direct version of that.

## A weekly routine that protects building time

| When | What | Time |
|---|---|---|
| Monday | Write 3 one-line prompts from the week's support emails and calls | 15 min |
| Tuesday | Record all 3 in one session | 60 to 90 min |
| Wednesday | Edit, caption, schedule for Wed, Fri and Mon | 45 min |

That's under 3 hours a week. If a launch week eats it, post one demo and skip the rest. A missed week costs less than a rushed, inaccurate one.

## Keep the demo honest

- Record the product as it ships today. If a feature is in beta, say so on screen.
- Show the slow step if there is one. Viewers who later find a hidden delay stop trusting the next video.
- Don't show customer data. Use a demo workspace with made-up names.

## Check it against the business, monthly

Views alone don't tell you much. Once a month, compare the videos against signups, demo requests or replies that mention a video. Keep the format that brings people who match your customer, even if another one gets more views. See the [FAQ](/faq) for what Post0 can post for you.
`,
  faq: [
    {
      question: 'Do I have to show my face or personal life?',
      answer:
        'No. A clear explanation over a screen recording, with your voice, shows how you think. Your private life can stay private.',
    },
    {
      question: 'Should every product update become a video?',
      answer:
        'No. Only the changes that help a future customer understand a problem or make a decision. Internal updates can stay in the changelog.',
    },
    {
      question: 'How long should a founder demo be?',
      answer:
        'Long enough for one task from start to finish, often 30 to 90 seconds. Keep it under 3 minutes so the same file fits TikTok, Reels and YouTube Shorts.',
    },
  ],
  sources: [
    {
      label: 'Wyzowl: video marketing statistics 2027',
      url: 'https://wyzowl.com/video-marketing-statistics/',
    },
  ],
};
