import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const podcastHooksAndTitles: Post0BlogPost = {
  slug: 'podcast-hooks-and-titles',
  title: 'Podcast Clip Hooks and Titles That Tell People What They Will Hear',
  description:
    "Write accurate podcast clip titles with a question-to-answer worksheet, before-and-after examples, and a check against overpromising the guest's point.",
  keyword: 'podcast clip titles',
  publishAt: '2027-03-19T14:00:00Z',
  answer:
    'Write the clip\'s answer in one sentence, then make the title the question it answers, using the guest\'s own scope. "Why most first podcasts stop at episode 7" beats "This changed everything". Put the same question on screen for the first 3 seconds. TikTok\'s ad guide found over 63% of its highest click-through videos show the key message in the first 3 seconds.',
  shareLine: 'The title is the question the clip answers.',
  body: `
## Find the clip's one-sentence answer

Before writing a title, write what the speaker actually says, in one sentence: "Most first podcasts stop around episode 7 because the host runs out of guests they already know." If you can't write that sentence, the clip isn't complete yet.

## Rewrite vague or inflated titles

| Weak title | Problem | Better title |
|---|---|---|
| "This changed everything" | Says nothing about the content | "Why most first podcasts stop at episode 7" |
| "The only marketing advice you need" | Promises more than the clip | "One way to book guests you don't know yet" |
| "She destroyed this myth" | Overstates the tone | "Do you need a big audience to get guests?" |
| "Episode 42 clip" | No reason to watch | "How to ask a guest for a clip they'll share" |

## Add context without a long intro

The clip's first 3 seconds do the work an intro would:

| Seconds | On screen |
|---|---|
| 0 to 3 | The question as text: "Why do first podcasts stop at episode 7?" |
| 0 to 3 | Speaker's name and role, small: "Maya, host of a 200-episode show" (example) |
| 3 onward | The answer, captioned |

## Match the title to the scope

If the speaker says "for interview shows", the title shouldn't say "for podcasts". If they say "usually", the title can't say "always". Run the [clip context checklist](/blog/podcast-clip-context-checklist) before you post.

## Review after posting

After 7 days, compare clips by average watch time and episode-link clicks, not views alone. If a clear title gets fewer views but more listens, it's doing its job. For choosing clips in the first place, see [podcast clips for social media](/blog/podcast-clips-for-social-media).
`,
  faq: [
    {
      question: 'How long should a podcast clip title be?',
      answer:
        'Short enough to read in 3 seconds on screen, about 6 to 10 words. YouTube allows up to 100 characters, but the first 40 or so matter most.',
    },
    {
      question: 'Are clickbait titles worth it?',
      answer:
        'They may bring views, but viewers who feel misled leave early and rarely click to the episode. Guests may not share them either.',
    },
    {
      question: 'Should the title and on-screen hook match?',
      answer:
        'Yes. The on-screen text is the title for anyone watching in the feed.',
    },
  ],
  sources: [
    {
      label: 'TikTok for Business: creative tips for auction ad performance',
      url: 'https://ads.tiktok.com/business/en-US/blog/9-creative-tips-to-drive-auction-ad-performance',
    },
  ],
};
