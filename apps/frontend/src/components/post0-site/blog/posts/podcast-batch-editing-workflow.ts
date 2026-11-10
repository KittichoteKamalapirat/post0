import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const podcastBatchEditingWorkflow: Post0BlogPost = {
  slug: 'podcast-batch-editing-workflow',
  title: 'A Podcast Clip Editing Workflow for a Solo Host',
  description:
    'Batch podcast clip editing with a timestamp log, editorial pass, caption review, export naming system, and final destination checks for a solo host.',
  keyword: 'podcast editing workflow',
  publishAt: '2027-05-12T14:00:00Z',
  answer:
    'Edit podcast clips in passes: select complete ideas, build accurate cuts, adapt the visuals, correct captions, and review the exports. Keep source timestamps and final versions organized so you do not repeat editorial decisions or publish an old draft.',
  shareLine: 'Batch the tasks, keep the editorial judgment.',
  body: `
## Separate selection from polishing

Do not spend an hour animating captions before deciding whether the excerpt is worth publishing. First identify complete, relevant moments using the [clip selection worksheet](/blog/podcast-clips-for-social-media). Record why each one belongs.

A short selection log can contain the source timestamp, question answered, missing context, visual needs, and review status. Reject weak candidates early rather than trying to rescue every recording.

## Work in five passes

1. **Editorial cut:** include the necessary question, answer, example, and qualification.
2. **Visual adaptation:** choose a crop or layout that keeps the important speaker and material visible.
3. **Caption correction:** check names, specialist vocabulary, numbers, and speaker changes.
4. **Packaging:** add an accurate title, brief context, and the appropriate next step.
5. **Export review:** watch the actual final file from beginning to end.

Batching similar tasks reduces setup work, but do not let a template override an individual clip's needs. A two-person disagreement may need a different layout from a single-speaker explanation.

## Use unambiguous file names

| File | Purpose |
|---|---|
| episode-18-clip-02-source | Original selected material |
| episode-18-clip-02-review-v1 | Draft for feedback |
| episode-18-clip-02-approved | Final file for publishing |
| episode-18-clip-02-captions | Corrected transcript or caption record |

Keep review drafts out of the publishing folder. If you make a correction, update the version record rather than leaving multiple files with nearly identical "final" names.

## Check what the template can hide

A saved caption style can cover a guest's name card. A familiar crop can cut off an object being demonstrated. An automatic title can omit the condition that makes the answer accurate. Review these each time.

Listen on ordinary headphones or a phone speaker as well as your editing setup. An export that looks polished can still contain an abrupt audio cut or inconsistent speaker levels.

## Finish with a destination log

Record where each approved clip will publish, when, and with which caption. After it appears, add the live link. Use the [publishing workflow](/blog/creator-publishing-workflow) to distinguish a scheduled file from a verified post.

At the end of the month, review editing time and useful audience response. Simplify decoration before reducing the editorial checks that protect clarity and context.
`,
  faq: [
    {
      question: 'Should every clip use the same visual template?',
      answer:
        'A consistent style can save time, but the layout should fit the content. Change it when speakers, demonstrations, or on-screen information would otherwise be obscured.',
    },
    {
      question: 'What is the most important editing pass?',
      answer:
        'The editorial pass. A complete and accurate idea matters more than animation, and should be settled before polishing the clip.',
    },
  ],
};
