import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const podcastContentRepurposingMap: Post0BlogPost = {
  slug: 'podcast-content-repurposing-map',
  title:
    "A Podcast Content Repurposing Map That Starts with the Listener's Question",
  description:
    'Turn one podcast episode into distinct short lessons, a question-and-answer post, and a resource outline without repeating the same summary everywhere.',
  keyword: 'content repurposing workflow',
  publishAt: '2027-05-19T14:00:00Z',
  answer:
    'Repurpose an episode by mapping its strongest questions to formats that answer them well. A short clip can show one explanation, a written answer can clarify a decision, and a resource can organize a process; each should add a useful entry point rather than duplicate the same teaser.',
  shareLine: 'Choose the question before the format.',
  body: `
## Inventory the episode's useful ideas

List the concrete questions the conversation answers. For each, note the source timestamp and whether the answer depends on a visual, a story, a comparison, or a sequence.

Do not start with a quota such as "ten assets from every episode." Some conversations support several strong pieces; others are valuable mainly as a full-length exchange.

## Map questions to formats

| Episode material | Suitable output | Editorial work needed |
|---|---|---|
| One complete explanation | Standalone short clip | Restore the question and check context |
| A decision with tradeoffs | Written question-and-answer post | State conditions and avoid overgeneralizing |
| A repeatable sequence | Checklist or worksheet | Verify the order and fill missing steps |
| A personal story | Story excerpt | Preserve beginning, choice, and consequence |
| A confusing distinction | Fresh host explanation | Use an original example and attribute the idea |

These are format choices, not promises that Post0 generates them. Production and editing happen in the tools you choose before publishing the finished video.

## Preserve source and attribution

Keep the original recording linked to every derived piece. When a guest supplied an idea, credit them appropriately. If you paraphrase, do not put the paraphrase in quotation marks or imply it is an exact transcript.

Review any rights for promotional excerpts, written adaptations, images, and music. A format change can introduce new material and new permission questions.

## Make each output useful alone

A short clip should answer its opening question. A written post should not require someone to watch the episode to understand the basic point. A worksheet should contain enough instruction to be usable rather than simply repeat the episode's title.

Connect the outputs when it helps. "The episode explores the tradeoffs behind this checklist" gives a specific reason to continue. Avoid making every piece a hollow bridge to another piece.

## Maintain an update trail

If a guest corrects a fact, find all outputs using that passage. Update the clip, written explanation, and resource where needed. A source map is valuable because repurposing multiplies both useful ideas and mistakes.

Use the [clip editing workflow](/blog/podcast-batch-editing-workflow) for production and the [publishing checklist](/blog/creator-publishing-workflow) for distribution. Review the entire map after a few episodes and keep formats that serve listeners at a sustainable production cost.
`,
  faq: [
    {
      question: 'Is repurposing the same as reposting?',
      answer:
        'No. Reposting distributes the same asset again. Repurposing adapts an idea into a format with a distinct job, while preserving accuracy and attribution.',
    },
    {
      question: 'Should I create every possible format from an episode?',
      answer:
        'No. Choose formats that help the intended audience and that you can produce well. More outputs are not automatically more useful.',
    },
  ],
};
