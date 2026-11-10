import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const validateProductMessagingWithVideos: Post0BlogPost = {
  slug: 'validate-product-messaging-with-videos',
  title:
    'Use Short Videos to Test Product Messaging Without Pretending It Is Proof',
  description:
    'Test how people understand a product with distinct problem, demo, and fit videos, while separating qualitative feedback from validated market demand.',
  keyword: 'product messaging testing',
  publishAt: '2027-04-28T14:00:00Z',
  answer:
    'Use short videos to learn which product explanations people understand and which questions remain. Compare specific messages across similar content, collect qualitative feedback, and treat engagement as a clue rather than proof of demand or willingness to pay.',
  shareLine: 'Test understanding before declaring validation.',
  body: `
## Write a testable communication question

"Will this go viral?" does not tell you much about product messaging. "Do solo tutors understand that this tool organizes their lesson materials?" is a clearer question.

Choose one audience, one problem, and one product outcome. Write what you expect viewers to understand and the kind of response that would reveal confusion.

## Compare distinct messages carefully

| Message | Video approach | What to observe |
|---|---|---|
| Problem first | Show the repeated task and its friction | Do viewers recognize the situation? |
| Outcome first | Show the completed result | Do they understand what changed? |
| Demonstration first | Walk through one real task | Can they explain how the product helps? |
| Fit first | State who the workflow is designed for | Are inquiries coming from suitable people? |

These are exploratory comparisons, not a controlled experiment by default. Topic, timing, audience distribution, and production quality can all affect the result.

## Keep the product behavior constant

Use the same supported workflow and similar production effort. If one video promises an unreleased feature while another shows current behavior, you are not simply testing wording.

Avoid changing the target audience, offer, and call to action at the same time. You may still learn from the responses, but it will be harder to explain why they differed.

## Read replies for comprehension

Look for people describing the task accurately, asking relevant setup questions, or explaining why the workflow does not fit. A polite compliment is not the same as buying intent. A critical question may reveal a useful gap.

Do not infer willingness to pay from views alone. Interviews, actual product use, and real purchase decisions provide different evidence. Keep those sources separate in your notes.

## Turn the result into one revision

If viewers repeatedly misunderstand the starting state, make the prerequisite visible. If they expect a team feature you do not support, clarify the scope. If the message is clear but interest is weak, investigate the problem and audience rather than endlessly rewriting hooks.

Use the [customer-objection guide](/blog/customer-objection-video-ideas) to create a follow-up that addresses a genuine concern. The goal is a more accurate explanation and a better-informed product decision, not a flattering engagement chart.
`,
  faq: [
    {
      question: 'Does a popular product video validate the business?',
      answer:
        'No. It shows attention under particular conditions. Demand, retention, and willingness to pay need their own evidence.',
    },
    {
      question: 'Can I learn anything with a small audience?',
      answer:
        'Yes, especially about confusion and relevance. Describe the findings as qualitative and avoid treating a few responses as representative of an entire market.',
    },
  ],
};
