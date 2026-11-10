import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const educationalVideoSeriesPlan: Post0BlogPost = {
  slug: 'educational-video-series-plan',
  title: 'How to Plan an Educational Video Series Without Repeating Yourself',
  description:
    'Build a six-part teaching series with distinct learning outcomes, prerequisites, recap lines, and a simple way to connect standalone lessons.',
  keyword: 'educational video series',
  publishAt: '2027-04-23T14:00:00Z',
  answer:
    'Plan a series as a sequence of different learner actions, not six versions of the same tip. Give every episode a complete answer, state any prerequisite briefly, and connect it to the next useful lesson without making viewers hunt for missing context.',
  shareLine: 'A sequence of skills, not a sequence of teasers.',
  body: `
## Map the learner's path

Choose the final task first. For a beginner video-lighting series, the task might be setting up a clear talking-head shot in a small room. Work backward to the decisions someone needs to make: light direction, position, background, exposure, testing, and troubleshooting.

A series becomes repetitive when each episode offers a generic reminder such as "good lighting matters." Each one needs a distinct action the viewer can complete.

## Use this six-episode example

| Episode | Learner action | Demonstration |
|---|---|---|
| 1 | Identify the main light source | Compare a face toward and away from a window |
| 2 | Choose a position | Move the chair through two locations |
| 3 | Reduce a distracting background | Reframe the same room |
| 4 | Check the camera exposure | Show a controlled screen example |
| 5 | Record a test | Compare the preview with the export |
| 6 | Diagnose one failure | Fix a backlit example step by step |

This is an illustrative sequence. Adapt the order and accuracy to your own subject expertise rather than treating the table as a universal curriculum.

## Make every episode understandable alone

Open with the current problem. If a prior lesson matters, summarize the necessary point in a sentence: "We are keeping the main light in front of the subject." Then proceed to the new task.

Use consistent names and labels. If the same concept gets a new term in every episode, the series creates unnecessary work. A short recap can reinforce a concept without repeating the entire previous lesson.

## Record in production order

The best filming order may differ from the teaching order. Record all window examples together, then all screen recordings. Keep a shot list keyed to episode numbers so material does not end up in the wrong lesson.

Use the [script template](/blog/educational-video-script-template) for each episode. Check that each one includes an actual explanation or demonstration, not only an invitation to watch another part.

## Review the sequence as a whole

Watch all episodes in order for gaps, then watch one random episode for missing context. Ask whether a new viewer could understand the current lesson without seeing your profile first.

After publication, note where questions cluster. A missing prerequisite may deserve a new lesson; a confusing explanation may need a rewrite. Do not add more episodes merely to extend a series that has already delivered its useful outcome.
`,
  faq: [
    {
      question: 'Should I number my educational videos?',
      answer:
        'Numbering can help viewers follow a sequence, but titles should still describe the specific lesson. A number alone gives a new viewer little context.',
    },
    {
      question: 'Does every episode need a cliffhanger?',
      answer:
        'No. A complete answer builds trust. Connect the next lesson when it helps the learner take another meaningful step.',
    },
  ],
};
