import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const featureAnnouncementVideo: Post0BlogPost = {
  slug: 'feature-announcement-video',
  title: 'How to Announce a Feature with a Useful Short Video',
  description:
    'Replace a feature list with a short video that explains the user problem, shows the new behavior, and names availability and limits accurately.',
  keyword: 'feature announcement video',
  publishAt: '2027-04-02T14:00:00Z',
  answer:
    'A useful feature announcement shows what a user can now do and why the change matters. Demonstrate the current behavior, state who can access it, and distinguish the release from related work that is still planned.',
  shareLine: 'Show what changed for the user.',
  body: `
## Translate the internal change

Your team may describe a release as a refactor, new integration, or revised workflow. The buyer needs the consequence: fewer repeated steps, a clearer decision, or a task that is newly possible.

Write a before-and-after statement without invented performance numbers. "You can now see each destination's result separately" is specific if true. "Publishing is ten times easier" needs a measurement you probably do not have.

## Use a four-part explanation

| Part | What to include |
|---|---|
| Previous problem | The real friction the change addresses |
| New behavior | A visible demonstration in the current product |
| Availability | Relevant plan, account, region, or rollout conditions |
| Limit | What the change does not yet cover |

Keep the scope narrow. A release note listing five unrelated improvements often makes a weak short video because none gets enough explanation.

## Show the smallest complete workflow

Use a clean account and [screen-recording checklist](/blog/screen-recording-product-demo-checklist). Demonstrate the new behavior in context rather than showing only the new button.

If access is rolling out, avoid saying "available to everyone" unless that is accurate. A viewer who cannot find the feature should have a clear place to check their eligibility or current status.

## Write a caption that remains useful

Include the feature's purpose and a link route to maintained details. If the release date matters, use the actual date instead of "today" alone. A video may be discovered weeks after you publish it.

Do not mix a released improvement and a future promise into the same statement. A roadmap note should remain visibly separate from the demonstration of what works now.

## Close with a suitable next step

Existing users may need to try the workflow. Prospective users may need to assess whether the product fits. Choose one primary action based on who the video is for.

After publication, collect questions about access, setup, and limitations. Add the useful answers to the maintained product documentation and consider a follow-up video for the most common point of confusion.

The [founder-led marketing plan](/blog/founder-led-video-marketing) can include feature announcements, but not every release needs one. Give attention to changes that make a meaningful difference to the customer task.
`,
  faq: [
    {
      question: 'Should I include every improvement in one announcement?',
      answer:
        'For a short video, focus on one coherent user outcome. Put the full release detail in maintained notes and use separate explanations when the changes serve different tasks.',
    },
    {
      question: 'What if the interface changes after recording?',
      answer:
        'Review the video and its linked documentation. Correct or replace material that would mislead someone trying to use the feature.',
    },
  ],
};
