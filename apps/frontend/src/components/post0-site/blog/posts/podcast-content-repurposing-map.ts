import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const podcastContentRepurposingMap: Post0BlogPost = {
  slug: 'podcast-content-repurposing-map',
  title:
    "A Podcast Content Repurposing Map That Starts with the Listener's Question",
  description:
    'Turn one podcast episode into distinct short lessons, a question-and-answer post, and a resource outline without repeating the same summary everywhere.',
  keyword: 'content repurposing workflow',
  publishAt: '2026-12-23T04:50:00Z',
  answer:
    'List the questions the episode answers, then match each one to the format that suits it. A complete explanation becomes a short clip, a decision with tradeoffs becomes a Q&A post, and a repeatable sequence becomes a checklist. A personal story becomes a story excerpt, and a confusing distinction becomes a fresh explanation. Link every piece back to the original recording.',
  shareLine: 'Match each moment to the format that suits it.',
  body: `
## Start with a list of questions

While you listen back, write down every concrete question the conversation answers, with its timestamp. A 45-minute interview might give you 5 to 10. For each one, note what kind of moment it is.

Don't start from a quota like "10 assets per episode." Some episodes have 6 strong pieces, and some are best left as one full conversation.

## Match the moment to the format

| What the moment is | Format | What to do in the edit | Example from a 50-minute episode on starting a podcast |
|---|---|---|---|
| 1. One complete explanation | Short clip, under 3 minutes | Put the question on screen | 12:30, why the guest records video even for an audio show |
| 2. A decision with tradeoffs | Q&A post | Spell out when each option wins | 24:10, a USB mic or an XLR setup for a first show |
| 3. A repeatable sequence | Checklist | Check the order and fill any missing steps | 31:00, the 7 steps the guest runs before each recording |
| 4. A personal story | Story excerpt | Keep the start, the choice and the result | 38:45, the episode the guest lost because a recorder failed |
| 5. A confusing distinction | Fresh explanation | Re-explain it in your own words with a new example, and credit the guest | 44:20, the difference between a download and a listen |

Post0 publishes the finished videos. The cutting, writing and design happen in your own tools first.

## Why the clip is usually worth making

In Edison Research's Infinite Dial 2025, YouTube was the service US weekly podcast listeners used most often (33%), and 51% of Americans aged 12 and over had watched a podcast. A short vertical clip puts the episode in the feeds where those viewers already are.

## Credit and keep the source

Link the original recording from every piece, with its timestamp. Credit ideas to the guest who gave them. When you paraphrase, don't put it in quotation marks or present it as a transcript. A new format can bring new rights questions too, such as an image, a music bed or a quote card with the guest's photo. Clear those before you post.

## Make each piece work on its own

The clip should answer its opening question. The Q&A post should make sense to someone who never watches the episode. The checklist should be usable as it stands. A line like "the full episode covers the tradeoffs behind this checklist" gives a reason to listen without holding back the useful part.

## Keep a map for corrections

Keep one row per piece: the source timestamp, the format, where it was published and the link. If a guest corrects a fact at 24:10, you can find and fix every piece that used it in a few minutes. After 3 or 4 episodes, drop the formats that take the longest to make and get the least response.

For production, use the [batch editing workflow](/blog/podcast-batch-editing-workflow). For publishing, use the [publishing checklist](/blog/creator-publishing-workflow).
`,
  faq: [
    {
      question: 'Is repurposing the same as reposting?',
      answer:
        'No. Reposting shares the same asset again. Repurposing turns one idea into a new format with its own job, while keeping it accurate and credited.',
    },
    {
      question: 'Should I make every format from every episode?',
      answer:
        "No. Make the formats that suit the episode's moments and that you can do well. Five strong pieces from one episode beat ten thin ones.",
    },
    {
      question: 'Which format should I start with?',
      answer:
        'The short clip. It is the quickest to make from the recording, and it fits TikTok, Reels and Shorts as one file when you keep it under 3 minutes.',
    },
  ],
  sources: [
    {
      label: 'Podnews: Edison Research, The Infinite Dial 2025',
      url: 'https://podnews.net/press-release/edison-research-infinite-dial-2025',
    },
    {
      label: 'YouTube Help: Shorts up to 3 minutes',
      url: 'https://support.google.com/youtube/answer/15424877',
    },
  ],
};
