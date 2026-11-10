import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const podcastClipMetrics: Post0BlogPost = {
  slug: 'podcast-clip-metrics',
  title: 'Podcast Clip Metrics: What to Track Besides Views',
  description:
    'Measure podcast clips with a practical scorecard for relevant reach, listener questions, episode visits, production cost, and incomplete attribution.',
  keyword: 'podcast social media metrics',
  publishAt: '2027-04-26T14:00:00Z',
  answer:
    'Track whether podcast clips reach the right audience and create interest in the full conversation, alongside views. Keep platform engagement, episode visits, and podcast listening metrics separate so you do not mistake attention for confirmed new listeners.',
  shareLine: 'Separate clip attention from podcast listening.',
  body: `
## Give the clip a purpose

A clip can introduce a topic, teach a useful point, feature a guest, or invite listening. Write its primary purpose in the [episode calendar](/blog/podcast-content-calendar). This makes the review more meaningful than choosing whichever number looks largest afterward.

A video that teaches a complete point may be useful even when few people click away. That does not prove it grew the podcast, but it can still serve the show's audience.

## Keep three measurement layers

| Layer | Examples | What it does not prove |
|---|---|---|
| Clip attention | Views, retention, relevant replies | That someone listened to the episode |
| Destination interest | Episode-page visits, listening-option clicks | That a listening session happened |
| Podcast consumption | Host-reported downloads or listening data | That a particular clip caused the session |

Available definitions vary by platform and podcast host. Read the labels in your own tools and avoid presenting combined view totals as unique people.

## Add editorial and effort notes

Record the subject, excerpt type, title, guest, publication date, and approximate editing time. A clip that takes five times longer to make needs a clear reason to keep that format.

Include a note about context quality. A provocative excerpt that creates complaints about misrepresentation should not be declared successful solely because it attracted attention.

## Look for repeated audience signals

Relevant questions, people mentioning the full conversation, and listeners referring to a specific clip can help you understand what connects. These are useful qualitative signals, not a complete attribution model.

If several clips attract people outside the show's audience, narrow the subject and opening. If the right people respond but cannot find the episode, fix the destination and instructions before changing the editorial strategy.

## Review several episodes together

Compare similar clips from a few releases on the same platform. Note guest audience size, paid distribution, timely events, and other conditions that may affect results. A single breakout post is a weak foundation for a new production budget.

Choose one next test: clearer context, a different excerpt type, a more specific title, or a simpler destination. Write down the expected improvement before publishing so the review does not become a search for a flattering explanation.
`,
  faq: [
    {
      question:
        'Should I divide downloads by clip views to calculate conversion?',
      answer:
        'Only if you can establish that the downloads came from those views and the measurement periods and definitions are compatible. Usually the data does not support that simple calculation.',
    },
    {
      question: 'Are comments more valuable than views?',
      answer:
        "They answer different questions. Relevant comments can reveal audience interest or confusion; views describe attention under the platform's definition.",
    },
  ],
};
