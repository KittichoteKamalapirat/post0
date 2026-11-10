import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const buildInPublicVideoIdeas: Post0BlogPost = {
  slug: 'build-in-public-video-ideas',
  title: 'Build-in-Public Video Ideas That Matter to Potential Customers',
  description:
    'Choose useful build-in-public video topics with ten prompts that connect product decisions to customer tasks, without exposing private data or unfinished promises.',
  keyword: 'build in public',
  publishAt: '2027-01-29T14:00:00Z',
  answer:
    'Useful build-in-public videos connect a real product decision to a customer problem. Show what changed, why it matters, and what remains limited, rather than relying on daily progress updates or private revenue screenshots to create interest.',
  shareLine: 'Share decisions customers can understand.',
  body: `
## Distinguish the two audiences

Other builders may care about your tools, deployment setup, or coding process. Potential customers may care more about completing a task reliably. Both audiences can be valuable, but a video should know which one it serves.

If your goal is customer acquisition, make the user's situation visible before discussing how you built the solution. This helps you avoid attracting only peers who enjoy the process but do not need the product.

## Ten prompts to adapt

| Prompt | Customer connection |
|---|---|
| A task I watched someone repeat | Shows the workflow problem |
| A confusing label we rewrote | Explains a simpler decision |
| A feature we chose not to build | Clarifies who the product serves |
| A default we changed | Shows the consequence for ordinary use |
| A failure state we made clearer | Explains what users can recover from |
| A question that changed our onboarding | Addresses a real point of confusion |
| A limitation we now explain earlier | Helps buyers assess fit |
| A manual workaround we reduced | Shows the before-and-after task |
| A prototype we rejected | Explains the tradeoff without promising availability |
| A small release worth demonstrating | Shows actual current behavior |

Use fictional test data or appropriately permitted examples. A support ticket is not automatically public content because it inspired a feature.

## Turn a prompt into a short story

Use a simple sequence: the task, the friction, the decision, and the current result. For example, a scheduling app founder might explain why "scheduled" and "published" need separate labels. Show the actual behavior and the remaining responsibility to check results.

Avoid invented metrics such as "saved users hours" unless you have evidence for the stated number and scope. You can explain the mechanism without pretending to have measured an outcome.

## Label the state of the work

Say whether you are showing a sketch, prototype, beta, or released feature. If the interface changes later, update the caption or reference page when needed. A viewer discovering an old video should not be misled about what is currently available.

Do not publish credentials, private dashboards, customer names, or confidential business details for the sake of proof. A clean demonstration can often communicate the point more clearly.

## Keep the habit small

Capture ideas during normal work and choose a few worth explaining. Use the [founder-led plan](/blog/founder-led-video-marketing) to protect building time. A daily streak is less important than a consistent relationship between what you say and what the product actually does.
`,
  faq: [
    {
      question: 'Is build in public only for developers?',
      answer:
        'No. Designers, makers, educators, and other founders can explain decisions and work in progress. The useful question is whether the audience benefits from seeing the process.',
    },
    {
      question: 'Do I have to share revenue?',
      answer:
        'No. Share information you are comfortable making public and that is relevant to the story. Product decisions can be informative without private financial details.',
    },
  ],
};
