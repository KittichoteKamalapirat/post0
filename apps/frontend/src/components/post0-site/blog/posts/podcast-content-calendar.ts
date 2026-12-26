import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const podcastContentCalendar: Post0BlogPost = {
  slug: 'podcast-content-calendar',
  title: 'A Podcast Content Calendar Built Around One Weekly Episode',
  description:
    'Plan distinct podcast promotion videos with an episode-week calendar, clip roles, guest coordination, and a review routine that avoids repeating one teaser.',
  keyword: 'podcast content calendar',
  publishAt: '2026-12-23T04:50:00Z',
  answer:
    'Plan 3 to 4 posts around each episode, and give each one a different job. One sets up the question before release, one shows the best moment on release day, one offers a second way in later that week, and one follows up on what listeners asked. Make them all in one session, and make sure the plan still works if the guest never shares anything.',
  shareLine: 'One episode, four posts, four different jobs.',
  body: `
## Give every post its own job

Three posts that all say "new episode out now" do the same job three times. Each post should answer a different question a listener might have.

| When | Post | Its job | Example (episode on pricing a freelance service) |
|---|---|---|---|
| 1 to 2 days before | 20 to 30 second setup clip or text post | Is this topic for me? | "Tomorrow's guest stopped charging by the hour in 2021. Here's what she does now." |
| Release day | Best complete clip, 45 to 90 seconds | Is this conversation useful? | The guest explains how she sets a project price |
| 2 to 3 days after | A second clip with a different angle | Another way in | The mistake she made with her first fixed-price client |
| 5 to 7 days after | Host answers a real listener question | Keep the topic going | "Three of you asked what to do when a client wants hourly. Here's what she told me." |

If you're a solo host, start with the release-day clip and one follow-up. Two strong posts beat four rushed ones.

## Why video clips matter for podcasts now

In Edison Research's Infinite Dial 2025, 51% of Americans aged 12 and over had watched a podcast, and YouTube was the service weekly podcast listeners used most often (33%). So a clip on YouTube Shorts or TikTok reaches people where many of them already listen.

## Make it all in one session

Record the episode, then block out 2 hours in the same week to:

1. Pick 2 to 3 complete moments with the [clip selection worksheet](/blog/podcast-clips-for-social-media), and label each one with its job from the table.
2. Edit and caption them in one pass. See the [batch editing workflow](/blog/podcast-batch-editing-workflow).
3. Write the caption for each app, and schedule every post at once.

Keep these in one place: the episode title, release date, guest name (spelled right), the source timestamps, the final exports and the episode link.

## Send the guest a kit, but don't depend on it

Send the guest the approved clips, a suggested caption, the episode link and the release date, at least 2 days early. Make sharing optional. Your schedule should work even if they never post. Tagging them again and again doesn't fix an unclear plan.

## Review after the release week

For each post, note the views, the episode-link clicks and any listener questions. Keep these apart from downloads. Someone may see a clip on Tuesday and listen on Saturday in another app. Compare across 3 or more episodes before you change the plan, because one well-known guest can cause a spike that won't repeat. [Podcast clip metrics](/blog/podcast-clip-metrics) explains what each number does and doesn't prove.
`,
  faq: [
    {
      question: 'Should all the clips go out on release day?',
      answer:
        'No. Spacing them over a week gives each clip its own job and its own audience, and leaves room for a follow-up on real listener questions.',
    },
    {
      question: 'How many clips should I make per episode?',
      answer:
        "Start with 2 or 3 complete moments. Some episodes have more good moments than that, and some have fewer. Don't force a quota.",
    },
    {
      question: "What if the guest doesn't share?",
      answer:
        'The plan should not depend on them. Send the kit as an offer, and make sure your own posts carry the release.',
    },
  ],
  sources: [
    {
      label: 'Podnews: Edison Research, The Infinite Dial 2025',
      url: 'https://podnews.net/press-release/edison-research-infinite-dial-2025',
    },
  ],
};
