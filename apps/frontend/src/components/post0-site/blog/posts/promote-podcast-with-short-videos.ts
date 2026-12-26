import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const promotePodcastWithShortVideos: Post0BlogPost = {
  slug: 'promote-podcast-with-short-videos',
  title: 'How to Promote a Podcast with Short Videos Without Repeating Teasers',
  description:
    'Use teaching clips, contrasting opinions, host follow-ups, and clear episode destinations to give new listeners a useful reason to try your podcast.',
  keyword: 'how to promote a podcast',
  publishAt: '2027-04-12T14:00:00Z',
  answer:
    "Give each short video a different job instead of posting three teasers for the same episode: one complete answer from the episode, one host-to-camera summary, one guest-facing clip they can share, and one question for the audience. Link to a single episode page that works on any app. In Edison Research's Infinite Dial 2025, YouTube was the service weekly podcast listeners used most (33%), so put a link to the YouTube episode there too.",
  shareLine: 'Four videos, four different jobs, one reliable link.',
  body: `
## Offer a way in, not just an announcement

"New episode out now!" tells people an episode exists. A clip that answers one question gives them a reason to listen. Each video should be worth watching even for someone who never clicks.

## Give each video a different job

| Video | Job | Example (an episode about pricing) | When |
|---|---|---|---|
| 1. A complete answer | Shows what the show sounds like | The guest explains how they raised prices, 60 s | Release day |
| 2. Host summary | Gives the 3 takeaways to camera | "Three things I learned about pricing," 45 s | Day 2 |
| 3. Guest clip | Something the guest wants to share | Their best line, with their handle on screen | Day 3 |
| 4. Audience question | Starts a conversation | "Have you ever raised prices? What happened?" 20 s | Day 5 |

For choosing the clip in video 1, use [podcast clips for social media](/blog/podcast-clips-for-social-media).

## Make the destination reliable

- Use one episode page with links to every app: Apple Podcasts, Spotify, YouTube.
- Put the episode number and title in the caption, so people can search for it.
- Check the link works on a phone, logged out.
- If the clip is on YouTube Shorts, link the full episode as the related video.

## Keep the conversation going

Reply to comments for the first 48 hours. Good questions become next week's audience-question video, or a topic for a future episode. Plan the rhythm with the [podcast content calendar](/blog/podcast-content-calendar).

## Read results carefully

Views on a clip don't tell you how many people listened. Compare:

| Measure | Where to find it |
|---|---|
| Link clicks per clip | Your link tool or episode page |
| New followers on the show | Apple and Spotify dashboards, the week after |
| Downloads in the first 7 days | Your podcast host |

Compare episodes promoted the same way over a month, not one clip against another on a single day.
`,
  faq: [
    {
      question: 'How many short videos should I post per episode?',
      answer:
        'Three or four, each with a different job, spread over about a week.',
    },
    {
      question: 'Should podcast clips link to Apple, Spotify or YouTube?',
      answer:
        'To one episode page that links all three. Many listeners use YouTube, so include it.',
    },
    {
      question: 'How do I know if clips bring listeners?',
      answer:
        'Track link clicks and new follows in the week after, and compare over a month, not clip by clip.',
    },
  ],
  sources: [
    {
      label: 'Podnews: Edison Research, The Infinite Dial 2025',
      url: 'https://podnews.net/press-release/edison-research-infinite-dial-2025',
    },
  ],
};
