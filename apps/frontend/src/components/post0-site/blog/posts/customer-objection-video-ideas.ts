import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const customerObjectionVideoIdeas: Post0BlogPost = {
  slug: 'customer-objection-video-ideas',
  title: 'Turn Customer Objections into Helpful Product Videos',
  description:
    'Create product videos that answer real buying objections with evidence, prerequisites, limitations, and a clear distinction between questions and sales pressure.',
  keyword: 'customer objection content',
  publishAt: '2027-03-10T14:00:00Z',
  answer:
    'Turn an objection into a video by explaining the concern fairly and showing the evidence someone needs to decide. Answer the question directly, including when the product is not a fit, rather than treating every hesitation as something to overcome.',
  shareLine: 'Answer the concern, respect the decision.',
  body: `
## Collect questions without copying private conversations

Use recurring themes from demos, support requests, and sales conversations. Rewrite the general question in your own words and keep personal details in the appropriate private system.

"Will this work for several people approving the same campaign?" is a useful public question. A named customer's internal process is not required to answer it.

## Sort concerns before writing

| Concern | Useful video approach |
|---|---|
| I do not understand the workflow | Show one completed task |
| I am not sure it supports my situation | Explain requirements and limits |
| I worry about a failure | Show the actual status and recovery path |
| I do not know whether it saves effort | Compare the real steps without inventing time savings |
| I need something outside the scope | Explain the mismatch honestly |

Some objections reveal a product gap. Content should not disguise that gap with vague language.

## Use evidence matched to the question

If the concern is account limits, show the supported setup and link to current details. If it is reliability, explain what the status means and how to identify a failure. Do not claim perfect uptime or guaranteed delivery unless you have a defensible basis for that precise claim.

For a comparison of manual and product workflows, show the same task under similar conditions. Avoid making the manual route artificially difficult or skipping a product prerequisite.

## Include the boundary

A useful answer may be "this publishes your finished video to every account you connect; it is not an approval system for an agency." The viewer should leave better informed even when they choose another tool.

Post0's [FAQ](/faq) is the maintained reference for its own limits. A founder should keep an equivalent source for their product rather than hard-code volatile facts into many disconnected scripts.

## Turn the answer into a reusable asset

Use a plain title matching the question and a short demonstration or explanation. Link the video from a relevant help or product page when appropriate. Revisit it when the underlying behavior changes.

The [founder-led marketing plan](/blog/founder-led-video-marketing) can hold these videos alongside demos and decision stories. Choose questions that help buyers evaluate the product, not only questions that let you repeat the sales pitch.
`,
  faq: [
    {
      question: 'Should I answer objections about features I do not have?',
      answer:
        'Yes, when the question is relevant. State the current limitation clearly and avoid implying a roadmap item is already available.',
    },
    {
      question: "Can I use a customer's exact wording?",
      answer:
        'Use it only when appropriate and permitted. A general question in your own words usually communicates the concern without exposing a private conversation.',
    },
  ],
};
