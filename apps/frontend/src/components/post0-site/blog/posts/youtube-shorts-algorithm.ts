import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const youtubeShortsAlgorithm: Post0BlogPost = {
  slug: 'youtube-shorts-algorithm',
  title: 'How the YouTube Shorts Algorithm Works (In Plain English)',
  description:
    'How YouTube decides which Shorts to show: viewers choosing to watch, watch time, satisfaction and topic. What it means for what you post.',
  keyword: 'youtube shorts algorithm',
  publishAt: '2026-12-30T14:00:00Z',
  answer:
    'YouTube recommends Shorts that viewers choose to watch instead of swiping away, watch for longer, and seem satisfied with. It shows each Short to people likely to enjoy it, based on what they watched before. There is no trick: make Shorts that a specific audience wants to finish.',
  shareLine: 'Viewers choose, watch and enjoy. That is the signal.',
  body: `
## What YouTube says it looks for

YouTube has explained for years that its recommendations follow viewers, not videos. It tries to show each person what they are most likely to watch and enjoy. For Shorts, the signals that matter most are:

- **Choosing to watch.** In the Shorts feed, did people stop scrolling or swipe away? YouTube Studio shows this as **viewed vs swiped away**.
- **Watch time.** How much of the Short people watched, and whether they rewatched.
- **Satisfaction.** Likes, comments, shares, subscribes, and “not interested” or dislikes.
- **Relevance.** What the viewer has watched before, and what your Short is about.

## What this means in practice

- **Your first second decides most views.** If people swipe, the Short is not shown much further.
- **Niche helps.** When your Shorts share a topic, YouTube finds the right viewers faster.
- **Titles still matter.** Shorts also show up in search and on your channel, so describe what happens.
- **One flop does not hurt the next.** Each Short is tested on its own.

## Myths

| Myth | Reality |
|---|---|
| Adding #Shorts gets you into the feed | Shape and length decide that, not the hashtag |
| Posting at the perfect minute is key | Timing helps a little; the video matters far more |
| Deleting a Short resets your channel | It does not; just make the next one better |
| Longer Shorts are pushed more | Shorts up to 3 minutes are allowed, but retention is what counts |

## Read your own signals

Open any Short in YouTube Studio. Compare the swipe-away rate and average view percentage across your Shorts, and make more of what works. See [how to get more views on Shorts](/blog/how-to-get-more-views-on-youtube-shorts) and [how to make Shorts people watch](/blog/how-to-make-youtube-shorts).
`,
  faq: [
    {
      question: 'Does the Shorts algorithm favour new channels?',
      answer:
        'Every Short gets tested with some viewers, so new channels can get views. What happens next depends on how those viewers respond.',
    },
    {
      question: 'Do Shorts hurt my long videos?',
      answer:
        'YouTube treats them separately in recommendations. Linking a Short to a related long video can send viewers to it.',
    },
  ],
  sources: [
    {
      label: 'YouTube: how YouTube recommendations work',
      url: 'https://www.youtube.com/howyoutubeworks/product-features/recommendations/',
    },
  ],
};
