import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const buildInPublicVideoIdeas: Post0BlogPost = {
  slug: 'build-in-public-video-ideas',
  title: 'Build-in-Public Video Ideas That Matter to Potential Customers',
  description:
    'Choose useful build-in-public video topics with ten prompts that connect product decisions to customer tasks, without exposing private data or unfinished promises.',
  keyword: 'build in public',
  publishAt: '2027-01-29T14:00:00Z',
  answer:
    'Make build-in-public videos about what changes for the customer, not about your metrics. Show a task you watched someone repeat, a label you rewrote, or a feature you chose not to build, and always show the real current product. Post 1 to 2 a week from real decisions, and label anything unreleased.',
  shareLine: 'Build in public for customers, not other founders.',
  body: `
## Two audiences, two kinds of post

| | Other founders | Potential customers |
|---|---|---|
| They want | MRR, growth tactics, lessons | Will this solve my problem? |
| Good post | "How we got to $5k MRR" | "Why scheduling 3 TikTok accounts took 12 steps, and how it takes 3 now" |
| Risk | Builds a following that never buys | None, if it's honest |

Both are fine. But only the second kind brings users. Keep founder-audience posts for X or LinkedIn, and make short videos for the people who'd use the product.

## 10 prompts to adapt

| Prompt | What it shows the customer |
|---|---|
| A task I watched a user repeat 5 times | The problem in their own workflow |
| A confusing label we rewrote | A decision got simpler |
| A feature we chose not to build | Who the product is for |
| A default we changed | What happens in normal use now |
| An error message we made clearer | What they can recover from |
| A question that changed our onboarding | A real point of confusion, fixed |
| A limit we now explain earlier | Whether it fits them |
| A manual workaround we removed | The before-and-after task |
| A prototype we threw away | The tradeoff, with no promise |
| A small release worth showing | What actually works today |

## Turn a prompt into a 45-second video

1. **The moment** (10 s): "A user sent us this screenshot: 12 steps to post one video to 3 accounts."
2. **The change** (20 s): screen-record the new flow, in real time.
3. **Why** (10 s): the tradeoff. "We dropped per-account captions from step 1. You can still edit them after."
4. **Status** (5 s): "Live today for everyone," or "In beta, not released."

## Label the state of the work

Viewers can't tell a Figma mockup from a shipped feature. Put one of these on screen every time: **Live**, **Beta**, **Prototype, may not ship**. Showing an unreleased feature as if it were live is the quickest way to lose trust, and in some places it can count as misleading advertising.

## Keep the habit small

| When | What | Time |
|---|---|---|
| During the week | Note any user question or decision worth showing, in one line | 1 min each |
| Friday | Pick 2, record both | 40 min |
| Next week | Post on Tuesday and Thursday | 10 min to schedule |

See [founder-led video marketing](/blog/founder-led-video-marketing) for the three formats to rotate.
`,
  faq: [
    {
      question: 'Should I share revenue numbers?',
      answer:
        "Only if you're comfortable with it, and know who it's for. Revenue posts attract other founders. Customers care about what the product does for them.",
    },
    {
      question: "Can I show features that aren't released yet?",
      answer:
        "Yes, if every frame is labelled Prototype or Beta, and you don't promise a date you can't keep.",
    },
    {
      question: 'How often should I post build-in-public videos?',
      answer:
        'One to two a week, from real decisions. If nothing changed for the customer that week, skip it rather than inventing an update.',
    },
  ],
};
