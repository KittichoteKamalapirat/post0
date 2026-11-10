import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const promotePodcastWithShortVideos: Post0BlogPost = {
  slug: 'promote-podcast-with-short-videos',
  title: 'How to Promote a Podcast with Short Videos Without Repeating Teasers',
  description:
    'Use teaching clips, contrasting opinions, host follow-ups, and clear episode destinations to give new listeners a useful reason to try your podcast.',
  keyword: 'how to promote a podcast',
  publishAt: '2027-04-12T14:00:00Z',
  answer:
    'Promote a podcast by showing the value of the conversation in a standalone clip, then explain what the full episode adds. Use different excerpts for different listener questions and make the episode easy to find without assuming every viewer already knows the show.',
  shareLine: 'Let the conversation demonstrate its value.',
  body: `
## Offer an entry point, not just an announcement

"Episode 42 is live" matters mainly to people who already follow the show. A new listener needs a reason to care about the subject. A complete answer, a practical story, or a carefully framed disagreement can provide that reason.

Describe the audience and question plainly. A clip about preparing a first market stall is more specific than "a conversation about entrepreneurship."

## Use four different promotion roles

| Role | What to show | What the episode adds |
|---|---|---|
| Useful answer | One complete practical point | More examples and conditions |
| Story | A beginning, decision, and consequence | The wider context of the experience |
| Contrast | Two genuinely different approaches | The tradeoffs behind each |
| Host follow-up | A response to a listener's question | A route into the original discussion |

Do not force all four out of every episode. Use the moments the recording actually supports. The [selection guide](/blog/podcast-clips-for-social-media) helps distinguish a complete idea from a fragment.

## Make the destination reliable

Use a clear episode page or another stable destination you control. Include the title, guest, topic, and listening options. Check that the profile link and any platform-supported link routes work for someone who is not signed in to your account.

Tell viewers what they will find: "The full episode includes the packing checklist and the decision about which products to bring." That is more helpful than a generic demand to listen.

## Continue the conversation

After release, read the relevant questions. Record a short host response when it clarifies the topic or corrects a misunderstanding. Avoid re-cutting the same teaser with different captions and calling it a new idea.

A question can also help you plan a future guest or episode. Keep the general issue in your backlog without collecting unnecessary personal information from commenters.

## Interpret results with care

Track episode-page visits, listener feedback, and podcast-host metrics where available. People may discover the show in one place and listen later elsewhere, so exact attribution is often incomplete.

Compare several releases and note unusual conditions such as a guest sharing to a large audience. Do not promise that a particular clip formula converts a fixed percentage of viewers into listeners.

Use the [podcast calendar](/blog/podcast-content-calendar) to make promotion manageable. The best schedule is one you can maintain while producing a show worth returning to.
`,
  faq: [
    {
      question: 'Should a clip reveal the best part of the episode?',
      answer:
        'It should provide real value. The full episode can add context, examples, and a broader conversation rather than holding back the answer promised by the clip.',
    },
    {
      question: 'How do I know a clip caused a listen?',
      answer:
        'Use available referral information and listener feedback, but acknowledge missing attribution. A change in downloads alone does not prove one clip caused it.',
    },
  ],
};
