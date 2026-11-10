import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const courseLaunchVideoPlan: Post0BlogPost = {
  slug: 'course-launch-video-plan',
  title: 'A Course Launch Video Plan for an Educator Working Alone',
  description:
    'Plan a course launch around problem awareness, a sample lesson, course fit, and enrollment details, with an adaptable two-week video schedule.',
  keyword: 'online course launch content',
  publishAt: '2027-05-07T14:00:00Z',
  answer:
    "A useful course launch explains the learner's problem, demonstrates a small part of your teaching, and makes the course's scope and enrollment details clear. Organize videos around those decisions instead of repeating an enrollment announcement for two weeks.",
  shareLine: 'Help learners decide before asking them to enroll.',
  body: `
## State the course promise narrowly

Write who the course serves, what learners will practice, what they need before starting, and what is outside its scope. "Learn to sew a simple tote bag" is easier to assess than "become a creative entrepreneur."

Check that the sales page and videos describe the same curriculum. If dates, support, materials, or access periods change, update every affected draft before scheduling.

## Use this two-week example

| Stage | Video | What it helps the learner decide |
|---|---|---|
| Week 1, first post | Demonstrate a common beginner mistake | Do I recognize this problem? |
| Week 1, second post | Teach one complete mini-lesson | Does this teaching style work for me? |
| Week 1, third post | Show prerequisites and materials | Am I ready for this course? |
| Week 2, first post | Walk through one practice exercise | What work will I actually do? |
| Week 2, second post | Answer a genuine enrollment question | Does the format fit my situation? |
| Week 2, third post | Explain enrollment and the next date | What is the next step? |

This is a planning example, not an optimal launch frequency. Adjust it to your production capacity and how much information the audience needs.

## Make the sample lesson complete

Choose a bounded skill that viewers can try without enrolling. Show the result, explain the important step, and include a practice prompt. A sample teaches people what your instruction feels like; it should not merely list module names.

Use the [lesson script template](/blog/educational-video-script-template) to keep it focused. Leave room to explain what the full course adds: practice, feedback, a sequence, or depth. Avoid implying that the free clip is deliberately incomplete.

## Explain fit and limits

Say when the course is not appropriate. A beginner course may not fit advanced learners; a self-paced course may not provide live individual feedback. Clear boundaries can reduce mismatched enrollments.

If you share student work, obtain permission and describe it accurately. Do not imply a result is typical or guaranteed without support. Prefer showing the actual task and feedback process over making broad income or transformation claims.

## Audit the scheduled queue

Check dates, prices, availability, captions, and landing-page links. Time-sensitive videos should have a reminder for review or removal after the launch. An old "doors close tonight" clip is misleading when discovered later without context.

Keep a master checklist of published URLs and revise it when enrollment details change. The [publishing workflow](/blog/creator-publishing-workflow) covers final-file and destination checks; make sure launch urgency does not skip them.
`,
  faq: [
    {
      question: 'How many launch videos do I need?',
      answer:
        'Enough to answer the important purchase questions clearly. The six-video example is a manageable plan, not a requirement or a guarantee of enrollments.',
    },
    {
      question: 'Should every launch video ask viewers to buy?',
      answer:
        "No. Match the next step to the video's purpose. A practice lesson can invite an exercise; an enrollment explanation can point to the course details.",
    },
  ],
};
