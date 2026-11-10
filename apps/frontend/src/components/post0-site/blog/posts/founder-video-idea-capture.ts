import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const founderVideoIdeaCapture: Post0BlogPost = {
  slug: 'founder-video-idea-capture',
  title: 'A Low-Effort Video Idea System for Busy Founders',
  description:
    'Capture useful founder video ideas during normal work with a five-field note, a privacy filter, and a weekly selection routine tied to customer questions.',
  keyword: 'founder content ideas',
  publishAt: '2027-04-14T14:00:00Z',
  answer:
    'Capture the customer question and product decision while the context is fresh, then choose a few ideas during a weekly review. A short structured note is enough; you do not need to film every event or maintain a daily public diary.',
  shareLine: 'Collect the decision while you remember why.',
  body: `
## Capture moments that explain a customer task

Look for a repeated question, a confusing screen, a meaningful tradeoff, or a released improvement. These moments can become useful content because they already connect the product to a person's work.

Avoid collecting every coding detail. An idea backlog should reduce decisions later, not become a second archive of your entire working day.

## Use a five-field note

| Field | Example |
|---|---|
| Question | How do I know whether all destinations published? |
| Person | A solo creator checking a finished batch |
| Evidence | Clean test account showing separate results |
| Teaching point | Scheduled, successful, and failed states mean different things |
| Boundary | The video must match the actual current product |

This is an illustrative product-content note. Use the supported behavior of your own app rather than borrowing the claim unchanged.

## Keep private material out

Write the general question in your own words. Do not paste customer emails, private dashboards, recordings, or credentials into a marketing idea tool. Keep any source reference in the appropriate private system and use fictional data in public demonstrations.

If the idea depends on a customer's story, assess permission and confidentiality before developing it. Many useful lessons can be taught without publishing the original situation.

## Review the backlog once a week

Choose ideas that are relevant, accurate, demonstrable, and timely enough to matter. Archive those tied to a problem the product no longer has. Move roadmap ideas to a separate list so they are not accidentally presented as released features.

Select one idea you can explain simply and one that deserves a demonstration. Use the [SaaS demo script](/blog/saas-demo-video-script) for the latter. Keep a realistic limit on recording time so the system supports the product work.

## Turn the note into a production task

Write the opening answer, the shots needed, the next step, and the fact you need to verify. A good note should make filming easier; if it still says only "talk about onboarding," refine the question before recording.

After publication, store the link beside the note and record the questions it produced. The best follow-up may be a clarification of that video rather than a completely new topic.

Over a month, compare the system's effort with the usefulness of the resulting content. Simplify fields you do not use, but keep the audience, evidence, and scope visible.
`,
  faq: [
    {
      question: 'Do I need a special content planning app?',
      answer:
        'No. A small table or notes document can work if it is easy to capture ideas and review them consistently.',
    },
    {
      question: 'Should I film while I am building?',
      answer:
        'Only when it is convenient, safe, and appropriate. Capturing a short idea note and recording later often gives you a clearer explanation with fewer interruptions.',
    },
  ],
};
