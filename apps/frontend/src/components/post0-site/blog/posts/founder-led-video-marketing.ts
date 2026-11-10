import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const founderLedVideoMarketing: Post0BlogPost = {
  slug: 'founder-led-video-marketing',
  title: 'Founder-Led Video Marketing When You Are Also Building the Product',
  description:
    'Plan founder-led videos around customer problems, product demonstrations, and honest decisions, with a sustainable weekly workflow for an indie founder.',
  keyword: 'founder led marketing',
  publishAt: '2027-01-15T14:00:00Z',
  answer:
    'Founder-led video marketing works best when the founder explains customer problems and shows how the product addresses them. Choose a small recurring format, use real product evidence, and protect building time instead of turning every working day into a content production day.',
  shareLine: 'Explain the customer problem, then show the product.',
  body: `
## Lead with the buyer's work

Your implementation details may be interesting to other builders without helping a buyer decide. Start with the task the buyer wants to complete: sending an invoice, preparing a lesson, or checking a publishing result.

A technical detail belongs when it explains a meaningful tradeoff. "We changed our queue" is an internal update. "A failed destination now has a separate result so you can identify what needs attention" explains a user consequence, if that is what your product actually does.

## Use three recurring formats

| Format | Prompt | Evidence to show |
|---|---|---|
| Problem explanation | What makes this task frustrating? | A realistic workflow or original example |
| Product demonstration | How does the current product handle it? | The actual working interface |
| Decision story | Why did we choose this limit or behavior? | The tradeoff and who it serves |

Do not present planned features as available. Label prototypes and future work explicitly, and avoid recording a polished mockup as though it were a live product.

## Use a narrow weekly routine

Keep a note of customer questions during normal work, without copying private data into a content folder. Once a week, choose one question and one product change that are ready to explain. Record the demonstration using a clean test account.

A sample week could contain one problem video and one demo. Add a decision story only when there is a real decision worth sharing. The schedule should be supported by the product work, not compete with it for every hour.

## Make the demonstration honest

Show a typical path and the important limits. If the workflow needs a particular account type or a paid plan, say so when it matters. Do not cut out a necessary manual step to make the product look more automatic.

Hide customer details, credentials, browser notifications, and private dashboards before recording. Review the final export for accidental exposure rather than assuming the crop removed everything.

## Review business relevance

Track relevant questions, suitable signups or inquiries where measurable, and the time spent producing videos. A post celebrated by other founders may be useful community participation, but it is not proof that the buyer message works.

Keep product facts in a maintained source and link to current details instead of embedding volatile pricing in every video. Post0's own [FAQ](/faq) illustrates the kind of reference a viewer can check before choosing a publishing workflow.
`,
  faq: [
    {
      question: 'Do founders need to share personal details to build trust?',
      answer:
        'No. Clear explanations, accurate demonstrations, and honest tradeoffs can show how you think without exposing your private life.',
    },
    {
      question: 'Should I share every feature I ship?',
      answer:
        'Share changes that help the intended customer understand a problem or make a decision. Internal updates do not all need to become marketing content.',
    },
  ],
};
