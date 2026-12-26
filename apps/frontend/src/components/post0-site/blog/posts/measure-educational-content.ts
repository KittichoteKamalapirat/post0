import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const measureEducationalContent: Post0BlogPost = {
  slug: 'measure-educational-content',
  title: 'How to Measure Educational Content Beyond Views',
  description:
    'Review educational videos using comprehension signals, relevant questions, resource use, and suitable inquiries, with a simple monthly review table.',
  keyword: 'educational content metrics',
  publishAt: '2027-05-17T14:00:00Z',
  answer:
    'Decide what each lesson should help someone do, then measure that, not views. Saves, shares, "this worked" comments, questions that show confusion, and clicks to the next lesson tell you more. Review 8 to 10 lessons a month in one table, compare lessons of similar length and topic, and change one thing for next month.',
  shareLine: 'Measure what the lesson helps people do.',
  body: `
## Decide what the lesson should do

| Lesson goal | What shows it worked |
|---|---|
| Teach a quick technique | Saves, "tried it" comments |
| Explain a concept | Fewer confused questions, shares |
| Lead to a longer course | Clicks to the next lesson or the course page |
| Answer a common question | Fewer people asking it again |

## Use a small review table

| Lesson | Length | Avg watch % | Saves per 1,000 | Confused questions | Clicks to next |
|---|---|---|---|---|---|
| Fractions: common denominators | 60 s | 62% | 21 | 1 | 14 |
| Fractions: dividing | 75 s | 48% | 9 | 6 | 5 |
| Percent of a number | 55 s | 66% | 25 | 0 | 18 |

All numbers are examples. Here, "dividing" got the most confused questions and the lowest watch percentage. That's the lesson to re-explain, not the one with the fewest views.

Use the same five columns as the [video review scorecard](/blog/creator-video-review-scorecard), adjusted to teaching.

## Read the questions closely

Questions show where a lesson didn't land. Sort them:

| Kind | Example | What to change |
|---|---|---|
| Missing step | "Where did the 4 come from?" | Add the step on screen |
| Wrong term | "What's a reciprocal?" | Define it, or use a simpler word |
| Next step | "How do I do it with mixed numbers?" | That's next month's lesson |

## Compare like with like

A 30-second tip and a 3-minute explanation aren't comparable on watch percentage. Compare lessons of similar length, topic and app. On YouTube Shorts, also note that views count every play or replay since March 31, 2025, so check "engaged views" when comparing with older Shorts.

## Decide what changes next month

Pick one change for next month: re-record the most confusing lesson, add an on-screen step, or answer the top next-step question. Note it at the top of next month's table, so you can see whether it helped.
`,
  faq: [
    {
      question: 'What metrics matter for educational content?',
      answer:
        "Saves, shares, completion, clicks to the next lesson, and the kind of questions people ask. Views alone don't show learning.",
    },
    {
      question: 'How often should I review educational videos?',
      answer:
        'Monthly, 8 to 10 lessons at a time, with one change for next month.',
    },
    {
      question: 'Are comments useful data?',
      answer:
        'Yes. Sort questions into missing steps, unclear terms and next steps. Each kind points to a different fix.',
    },
  ],
  sources: [
    {
      label: 'TechCrunch: YouTube changes how it counts Shorts views (2025)',
      url: 'https://techcrunch.com/2025/03/26/youtube-is-changing-how-youtube-shorts-views-are-counted',
    },
  ],
};
