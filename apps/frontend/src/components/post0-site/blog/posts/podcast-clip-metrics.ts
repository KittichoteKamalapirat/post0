import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const podcastClipMetrics: Post0BlogPost = {
  slug: 'podcast-clip-metrics',
  title: 'Podcast Clip Metrics: What to Track Besides Views',
  description:
    'Measure podcast clips with a practical scorecard for relevant reach, listener questions, episode visits, production cost, and incomplete attribution.',
  keyword: 'podcast social media metrics',
  publishAt: '2026-12-23T05:04:00Z',
  answer:
    'Track podcast clips in three separate layers: clip attention (views, watch time, replies), episode interest (clicks to the episode) and listening (downloads or plays from your host). Each app counts these differently. A YouTube Shorts view counts the moment it starts playing, while a podcast download only counts after a full minute of audio is delivered. So never add the layers up into one number.',
  shareLine:
    'Clip views, episode clicks and listens are three different numbers.',
  body: `
## Each number means something different

| Layer | Where you see it | What it counts | What it doesn't prove |
|---|---|---|---|
| 1. Clip attention | YouTube Studio, TikTok Studio, Instagram insights | Views, average watch time, replies | That anyone listened to the episode |
| 2. Episode interest | Link clicks, your episode page's analytics | Visits and taps on "listen" | That a listen happened |
| 3. Listening | Your podcast host, Apple Podcasts Connect | Downloads, plays, engaged listeners | Which clip caused it |

The counting rules show why the layers don't add up:

- **YouTube Shorts:** since March 31, 2025, a view counts as soon as a Short starts or replays, with no minimum watch time. The older measure is now called **engaged views** in YouTube Analytics.
- **Podcast downloads:** under the IAB podcast measurement guidelines, a host counts a download only after at least 1 minute of audio is delivered. Repeat requests from the same IP address and app within 24 hours count once.
- **Apple Podcasts:** an "engaged listener" heard or watched at least 20 minutes or 40% of an episode.

So 10,000 Shorts views next to 300 downloads isn't a 3% conversion rate. The two numbers count different events, use different rules and cover different people.

## A worked example

Say one episode got 3 clips in its release week (example numbers):

| Clip | Views | Avg. watched | Replies | Episode-link clicks |
|---|---|---|---|---|
| Guest explains pricing | 12,400 | 41% | 18 | 52 |
| Funny outtake | 31,000 | 22% | 6 | 9 |
| Host answers a listener | 4,100 | 58% | 11 | 34 |

Downloads that week were 410, against an average of 340 over the previous 4 weeks.

What you can honestly say: the outtake reached the most people. But the pricing and listener clips each sent over 30 people toward the episode, and those viewers watched more of the clip. Downloads rose by 70, which fits with the clips helping, but it doesn't prove it. A bigger guest or a holiday week could explain it too.

## Note the cost and the context

Next to each clip, write the topic, the guest, the publish date and about how long the edit took. A clip that took 90 minutes needs a reason to beat one that took 15. Also note when a clip drew complaints that it misrepresented the guest. Attention that costs trust doesn't count as a win.

## Review 3 to 5 episodes at once

One breakout clip is a weak reason to change your format. Compare similar clips across several releases on the same app. Then pick one thing to test next, like clearer context in the first line or a more specific title. Write down what you expect to happen before you post.

Plan the clips in your [episode calendar](/blog/podcast-content-calendar), and choose them with the [clip selection worksheet](/blog/podcast-clips-for-social-media).
`,
  faq: [
    {
      question:
        'Should I divide downloads by clip views to get a conversion rate?',
      answer:
        'No. A Shorts view counts the moment a clip starts, while a download needs at least a minute of audio delivered and is deduplicated over 24 hours. The two use different rules and periods, so dividing one by the other gives a number that means nothing.',
    },
    {
      question: 'Are comments worth more than views?',
      answer:
        'They answer different questions. Views tell you how many times a clip started. Relevant comments and questions tell you whether the right people were interested, and what they want to hear next.',
    },
    {
      question: 'Which YouTube number should I compare with older clips?',
      answer:
        'Use engaged views. YouTube changed how Shorts views count on March 31, 2025, and engaged views keeps the older method, so it compares fairly with clips from before that date.',
    },
  ],
  sources: [
    {
      label:
        'TechCrunch: YouTube is changing how Shorts views are counted (March 2025)',
      url: 'https://techcrunch.com/2025/03/26/youtube-is-changing-how-youtube-shorts-views-are-counted',
    },
    {
      label: 'Martech: IAB podcast measurement guidelines',
      url: 'https://martech.org/iab-releases-newest-podcast-measurement-guidelines/',
    },
    {
      label: 'Apple Podcasts for Creators: listener analytics',
      url: 'https://podcasters.apple.com/support/5392-listener-analytics',
    },
  ],
};
