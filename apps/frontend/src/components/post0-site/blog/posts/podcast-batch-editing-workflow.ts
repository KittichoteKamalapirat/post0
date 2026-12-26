import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const podcastBatchEditingWorkflow: Post0BlogPost = {
  slug: 'podcast-batch-editing-workflow',
  title: 'A Podcast Clip Editing Workflow for a Solo Host',
  description:
    'Batch podcast clip editing with a timestamp log, editorial pass, caption review, export naming system, and final destination checks for a solo host.',
  keyword: 'podcast editing workflow',
  publishAt: '2026-12-23T04:50:00Z',
  answer:
    'Edit a batch of podcast clips in 5 passes, doing one kind of task across every clip before moving on: the cut, the vertical crop, the captions, the title, then a full watch of each export. Pick the clips before you polish anything, and name the files so a draft can never be posted by mistake.',
  shareLine: 'Five passes across all clips, not five tasks per clip.',
  body: `
## Pick before you polish

Don't spend an hour on animated captions before you know the clip is worth posting. Choose the moments first with the [clip selection worksheet](/blog/podcast-clips-for-social-media). Log each one in a row: source timestamp, the question it answers, any missing context, what needs to be on screen, and whether the guest needs to review it. Drop weak candidates now instead of trying to save them in the edit.

## Work in 5 passes

Do each pass for every clip in the batch, then move to the next pass. You set up each tool once instead of once per clip.

| Pass | What you do | Rough time for 4 clips |
|---|---|---|
| 1. Cut | Keep the question, the answer, the example and the caveat. Remove dead air that doesn't change the meaning. | 40 min |
| 2. Crop | Reframe to 1080 × 1920. Keep whoever is talking, and anything they point at, in frame. | 20 min |
| 3. Captions | Fix names, technical terms, numbers and speaker changes in the auto-captions. | 20 min |
| 4. Package | Add an accurate title, one line of context and the episode link. | 15 min |
| 5. Watch | Play each final export from start to finish on a phone. | 10 min |

The times are an example for 60 to 90 second clips, not a benchmark. Track your own for a few episodes. The point is that pass 5 is never skipped.

Why captions get their own pass: in a 2019 survey of 5,616 US adults by Verizon Media and Publicis, 69% said they watch video with the sound off in public. A misspelled guest name is the first thing those viewers read.

## Name files so drafts can't ship

| File | What it is |
|---|---|
| ep18-clip02-source.mp4 | The selected section of the original recording |
| ep18-clip02-review-v1.mp4 | Draft sent for feedback |
| ep18-clip02-review-v2.mp4 | Draft after the first round of changes |
| ep18-clip02-approved.mp4 | The only file that may be posted |
| ep18-clip02-captions.srt | The corrected caption file |

Keep review drafts out of the folder you publish from. Never end up with "final", "final2" and "final-real".

## Check what the template hides

A saved template saves time, and it can hide problems. Check these on every clip:

- The caption block covers the guest's name card, or sits under the app's buttons. Keep text inside the [safe zone](/blog/safe-zones-tiktok-reels-shorts).
- The crop cuts off the object being shown.
- The title drops the condition that made the advice accurate.
- One speaker is much louder than the other. Listen on a phone speaker, not just studio headphones.

## Finish with a publishing log

For each approved clip, record where it goes, when, and with which caption. Once it's live, add the link. The [publishing workflow](/blog/creator-publishing-workflow) separates "scheduled" from "checked and live". Once a month, look at your edit times. Cut decoration before you cut the checks.
`,
  faq: [
    {
      question: 'Should every clip use the same template?',
      answer:
        "Use one as a starting point, but change it when a clip needs it. A two-person disagreement needs both faces on screen, and a single-speaker explanation doesn't.",
    },
    {
      question: 'Which pass matters most?',
      answer:
        'The cut. A complete, accurate idea matters more than any animation, so settle it before you polish anything.',
    },
    {
      question: 'How many clips should I edit per batch?',
      answer:
        'All the clips from one episode, usually 2 to 4. Batching across several episodes saves more setup time, but it delays the first clip.',
    },
  ],
  sources: [
    {
      label:
        '3Play Media: Verizon Media and Publicis find viewers want captions (2019)',
      url: 'https://www.3playmedia.com/blog/verizon-media-and-publicis-media-find-viewers-want-captions/',
    },
  ],
};
