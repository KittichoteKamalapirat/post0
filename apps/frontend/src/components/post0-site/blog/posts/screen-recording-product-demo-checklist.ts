import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const screenRecordingProductDemoChecklist: Post0BlogPost = {
  slug: 'screen-recording-product-demo-checklist',
  title: 'A Screen Recording Checklist for Product Demo Videos',
  description:
    'Prepare a clean demo account, readable interface, accurate cursor movement, and safe export review before publishing a product screen recording.',
  keyword: 'screen recording checklist',
  publishAt: '2027-03-22T14:00:00Z',
  answer:
    'Prepare a product screen recording with realistic test data, a readable task path, and a clean desktop. Review the exported file for private information, missing steps, and claims that the actual interface does not support before publishing it.',
  shareLine: 'Record the workflow, not your private workspace.',
  body: `
## Prepare a dedicated demonstration state

Use a test account and original sample data that resemble the real task. Remove real customer records, internal dashboards, tokens, browser tabs, saved passwords, and notifications from the recording environment.

Do not rely on cropping as your only protection. A window move, menu, tooltip, or final frame can expose material outside the area you expected to show.

## Write the action list first

Choose one completed task using the [SaaS demo script](/blog/saas-demo-video-script). Write the starting state, required actions, and result. Decide which prerequisites need to be stated even if they are not shown.

| Preparation check | What to confirm |
|---|---|
| Account | Correct role, plan, and permissions for the demonstrated task |
| Data | Fictional or properly permitted material only |
| Interface | Important text remains readable at the final display size |
| Desktop | No sensitive tabs, notifications, or files in view |
| Script | Necessary steps are included and claims match current behavior |
| Result | The final state can be shown clearly |

## Record for the viewer's screen

A wide desktop recording shrunk into vertical video can make controls unreadable. Consider recording a narrower workflow area, rebuilding the layout with separate context and detail views, or choosing a mobile demonstration when that is the real use case.

Move the cursor deliberately and pause at the important state. Do not circle every button or add constant zooms; direct attention where the explanation needs it.

## Be honest about editing

Removing a wait can help pacing. Do not let it imply a processing speed or automation that users will not experience. If a sequence is sped up or steps are condensed, make that clear when the difference matters.

A demo should show the released behavior. Label beta or prototype screens explicitly. If an error occurs, re-record a valid path or explain the error as the subject of a separate video.

## Review the export in two passes

First watch for explanation quality: can someone see the action and result? Then inspect for exposure: names, emails, credentials, notifications, URLs with sensitive parameters, and hidden panels that briefly appear.

Check captions and narration against the final interface. A late edit can leave a spoken instruction pointing to a button that is no longer visible.

Save the final file, product version or recording date, and source project together. When the interface changes, you can identify which demo needs review rather than leaving outdated instructions in circulation.
`,
  faq: [
    {
      question: 'Is blurring enough to protect sensitive information?',
      answer:
        'Avoid recording sensitive information in the first place. If blurring is necessary, review every relevant frame and the exported file, including transitions and menus.',
    },
    {
      question:
        'Should I use a real customer account to make the demo credible?',
      answer:
        'Use realistic sample data instead. A demonstration can be credible without exposing private customer information.',
    },
  ],
};
