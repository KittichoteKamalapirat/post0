import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const creatorVideoReviewScorecard: Post0BlogPost = {
  slug: 'creator-video-review-scorecard',
  title: 'A Simple Video Review Scorecard for Small Creators',
  description:
    'Review your last ten videos with a copyable scorecard that separates topic, opening, delivery, audience actions, and production effort.',
  keyword: 'social media content audit',
  publishAt: '2027-04-21T14:00:00Z',
  answer:
    'Review a small set of comparable videos and record what each promised, how it delivered, and what relevant action followed. Use the pattern to choose one change for the next batch instead of judging your entire strategy from a single high-view post.',
  shareLine: 'Find a pattern before changing the plan.',
  body: `
## Choose a useful comparison set

Start with ten recent videos from one platform. If your formats differ widely, group demonstrations separately from commentary. A new account, a holiday campaign, and a paid promotion can have different conditions, so note those differences.

Do not compare raw view counts across platforms as though the definitions and distribution systems were identical. Keep the first review narrow enough that you can explain what happened in each clip.

## Copy the scorecard

| Field | What to write |
|---|---|
| Audience problem | The question the video answers |
| Opening promise | What the first sentence or image leads viewers to expect |
| Delivery | Whether the example actually answers that promise |
| Audience action | Saves, substantive replies, resource visits, or another relevant outcome |
| Effort | Approximate planning, filming, and editing time |
| Next test | One change worth making |

Use a short note rather than an artificial total score. A single number can hide the fact that a video was easy to produce but addressed the wrong audience.

## Walk through one example

Imagine a tabletop-lighting tutorial received modest views but several detailed questions about lamp position. Its opening showed the final frame, its explanation demonstrated the move, and it took little time to produce. That may justify a follow-up about distance, even if another clip received more general attention.

Now imagine a trend video got many views but no relevant questions or resource visits. It may still have entertainment value, but it is weaker evidence for the teaching subject. The lesson is not that trends are bad; it is that views alone do not answer your business question.

These are hypothetical examples, not Post0 customer results.

## Pick one change for the next batch

If several videos delay the promised demonstration, move the result earlier. If the subject attracts beginners but the language assumes experts, simplify the explanation. If the work takes too long, repeat a useful format with a new problem rather than rebuilding the edit from scratch.

Write the change as an action you can observe: "Show the finished setup before the explanation." Avoid a vague instruction such as "make content more engaging."

## Repeat on a manageable cadence

Review after enough new work exists to show a pattern. For a three-video week, a monthly review may be practical. Keep older notes so you can see what you tried, but do not describe a small sample as statistical proof.

Use the findings to update your [content pillars](/blog/content-pillars-for-solo-creators) and calendar. Leave successful elements alone long enough to learn whether the improvement repeats.
`,
  faq: [
    {
      question: 'What if my videos have very few views?',
      answer:
        'Start by reviewing clarity, relevance, and whether the promised answer is delivered. Small numbers make performance conclusions uncertain, but you can still improve the work itself.',
    },
    {
      question: 'Should I delete low-performing videos?',
      answer:
        'Low views alone are not a good reason. Correct or remove inaccurate, outdated, or inappropriate material; use other low-performing work as evidence for your next test.',
    },
  ],
};
