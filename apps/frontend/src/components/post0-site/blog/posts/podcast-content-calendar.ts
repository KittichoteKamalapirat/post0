import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const podcastContentCalendar: Post0BlogPost = {
  slug: 'podcast-content-calendar',
  title: 'A Podcast Content Calendar Built Around One Weekly Episode',
  description:
    'Plan distinct podcast promotion videos with an episode-week calendar, clip roles, guest coordination, and a review routine that avoids repeating one teaser.',
  keyword: 'podcast content calendar',
  publishAt: '2027-01-27T14:00:00Z',
  answer:
    "Build each episode's promotion around different listener decisions: what the episode is about, one useful idea, and why the full conversation is worth hearing. Prepare the clips and guest materials together, then leave room to respond to audience questions after release.",
  shareLine: 'One episode, several distinct reasons to listen.',
  body: `
## Assign a job to each post

An announcement, a teaching clip, and a follow-up should not all repeat "new episode out now." Each can answer a different question: Is this topic relevant? Is the conversation useful? What else will I learn?

Choose the audience before making clips. A show for first-time founders needs different context from a show for experienced operators, even when the guest is the same.

## Copy this release-week plan

| Slot | Content | Purpose |
|---|---|---|
| Before release | Short introduction to the episode's main question | Set a clear expectation |
| Release day | A complete excerpt with a specific insight | Demonstrate the conversation's value |
| Later in the week | A contrasting example or practical explanation | Reach viewers with another relevant entry point |
| Follow-up | Host response to a genuine audience question | Continue the topic rather than repeat the announcement |

This is an adaptable schedule, not a requirement to publish four times. A solo host may start with two strong clips and a clear episode page.

## Prepare the episode record

Keep the episode title, description, release date, guest name and spelling, source recording, clip timestamps, approved exports, and destination links in one place. Note any embargo or guest-review arrangement explicitly.

Choose clips using the [podcast selection worksheet](/blog/podcast-clips-for-social-media). Label the role of each clip so you do not accidentally edit three versions of the same point.

## Coordinate without depending on a guest's posting

Send the guest a concise package: approved clip, suggested caption, episode link, and timing. Make sharing optional unless your agreement says otherwise. The show's release plan should still work if the guest does not post.

Do not tag a guest repeatedly to compensate for an unclear promotion plan. Give them enough context to decide whether a particular clip suits their own audience.

## Review after the release window

Record which clips produced relevant questions, episode-page visits, or listener feedback. Treat attribution cautiously: someone may see a clip and listen later through a different app.

Compare results across several episodes before changing the whole schedule. A well-known guest or unusually timely subject can create a spike that does not generalize.

Keep the production calendar separate from the public release dates when you record in batches. A finished episode can still need fact checking, permission review, or an updated introduction before it is ready to publish.
`,
  faq: [
    {
      question: 'Should all clips publish on release day?',
      answer:
        'Not necessarily. Spacing distinct clips can give each one a clear purpose and leaves room for follow-up questions. The right schedule depends on your capacity and audience.',
    },
    {
      question: 'How many clips should I make per episode?',
      answer:
        'Start with the strongest two or three complete moments. Do not force a fixed quota when the recording offers fewer suitable excerpts.',
    },
  ],
};
