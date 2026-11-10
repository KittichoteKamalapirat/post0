import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const saasDemoVideoScript: Post0BlogPost = {
  slug: 'saas-demo-video-script',
  title: 'A SaaS Demo Video Script That Shows One Completed Task',
  description:
    'Write a short SaaS demo around a single user task with a sample script, clean test-data checklist, and an honest review of prerequisites and limits.',
  keyword: 'saas demo video',
  publishAt: '2027-02-12T14:00:00Z',
  answer:
    'A short SaaS demo should show one user completing one meaningful task. Open with the problem, show the necessary actions in the actual product, and finish with the result and any limit that affects whether the workflow fits.',
  shareLine: 'Show the task from start to result.',
  body: `
## Choose a task small enough to finish

"Tour our platform" invites a feature list. "Turn a saved draft into a scheduled post" gives the viewer an observable result. Choose a task that matters to your buyer and can be shown without skipping essential steps.

Write the prerequisite first. Does the user need a connected account, an uploaded file, a particular plan, or an administrator's permission? You do not need to demonstrate every setup step, but you should not hide a prerequisite that changes the buying decision.

## Copy this script pattern

| Part | What to say or show |
|---|---|
| Problem | Here is the repetitive task this user needs to finish |
| Starting state | The account is connected and the draft is ready |
| Action | Show the necessary clicks or taps with a brief explanation |
| Result | Show the confirmation and what it means |
| Limit | Explain what is still manual or unavailable |
| Next step | Point to the current product details or a suitable trial path |

Use your actual product behavior. This is a generic script structure, not a description of features available in every SaaS app.

## Record a clean environment

Create realistic test data and remove private accounts, credentials, browser tabs, and notifications. Set the screen size so the important controls remain readable when the recording becomes a vertical video.

Move deliberately. A cursor racing through the interface may demonstrate that you know the product, but it does not help a new viewer understand the steps. Cut waiting time when appropriate and disclose a sped-up sequence if it would otherwise imply unrealistic performance.

## Keep the explanation tied to the screen

Say what the action accomplishes, not only the name of the button. "Choose the destination account" helps more than "click this." Show the result long enough for someone to recognize it.

Do not replace a real error with a successful mockup. Re-record a normal successful path, or make a separate troubleshooting video that explains the failure accurately.

## Review the promise against the product

Watch the export with someone unfamiliar with the workflow, if possible. Ask them what the product just did and what they would need to do next. Misunderstanding may reveal a missing step or an overbroad opening.

Use the [founder-led content plan](/blog/founder-led-video-marketing) to connect demos to actual customer questions. A clear demonstration is a better asset than a montage of features that never reaches a result.
`,
  faq: [
    {
      question: 'Should I show the entire onboarding flow?',
      answer:
        'Only when onboarding is the subject. For a task demo, state important prerequisites and show the task completely rather than compressing every product step into one clip.',
    },
    {
      question: 'Can I use a prototype for a demo?',
      answer:
        'Yes, if you clearly label it as a prototype and do not imply the behavior is available in the released product.',
    },
  ],
};
