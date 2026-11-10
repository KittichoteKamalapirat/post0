import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const productLaunchSocialVideoPlan: Post0BlogPost = {
  slug: 'product-launch-social-video-plan',
  title: 'A Product Launch Social Video Plan for an Indie Founder',
  description:
    'Plan a small product launch with problem, demo, fit, and follow-up videos, plus a queue audit for changing dates, availability, and product claims.',
  keyword: 'product launch social media',
  publishAt: '2027-02-24T14:00:00Z',
  answer:
    'Plan launch videos around four decisions: whether the problem matters, how the product works, who it fits, and what to do next. Prepare only the claims and demonstrations that the released product can support, and review scheduled content when launch details change.',
  shareLine: 'Launch with evidence people can evaluate.',
  body: `
## Make a launch fact sheet

Before recording, write the release date, availability, supported use case, prerequisites, important limits, and current destination URL. Use the same facts on the landing page and in the videos.

If the release is a beta, explain what that means for the user. Avoid presenting an invitation list as immediate access or a prototype as a finished workflow.

## Build a four-video sequence

| Video | What it answers | Evidence |
|---|---|---|
| Problem | Why would I care? | A realistic example of the task |
| Demo | What does the product actually do? | One completed workflow |
| Fit | Is this for someone like me? | Prerequisites and important limitations |
| Follow-up | What are people confused about? | A genuine question and a clear answer |

This sequence can run over several days or weeks. Your release schedule and production capacity determine the timing; there is no universal launch posting frequency.

## Record the demo close to release

A [single-task demo](/blog/saas-demo-video-script) is easier to keep accurate than a long feature tour. Use a clean test account and the interface users will actually see. Recheck the export if the interface changes before launch.

Do not build a countdown around an uncertain release date. If the date moves, pause or update the queue rather than publishing contradictory announcements.

## Explain who should wait

A product may not fit teams, advanced use cases, certain regions, or people who need an unsupported integration. Naming those limits can reduce mismatched signups and support requests.

Separate your roadmap from current availability. A promised future feature should not be the only reason someone buys the current product.

## Keep room for the actual questions

Prewrite the factual launch material, but reserve capacity for what people ask after seeing it. A short answer to a common setup question may be more useful than another celebratory announcement.

Track published links, suitable signups where measurable, and recurring points of confusion. Do not treat all launch-week traffic as proof that one video worked; email, community posts, press, and direct referrals can overlap.

After launch, review time-sensitive clips for outdated dates, offers, and availability. A video can keep circulating long after the original campaign, so the context should remain understandable.
`,
  faq: [
    {
      question: 'How many launch videos are enough?',
      answer:
        'Enough to explain the problem, actual workflow, fit, and next step. Four is a useful planning example, not a requirement or a forecast of results.',
    },
    {
      question: 'Should I delete old launch announcements?',
      answer:
        'Review them for misleading or expired details. Update context where possible and remove material that can no longer be made accurate.',
    },
  ],
};
