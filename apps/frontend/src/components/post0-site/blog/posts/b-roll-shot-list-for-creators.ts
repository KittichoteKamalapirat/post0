import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const bRollShotListForCreators: Post0BlogPost = {
  slug: 'b-roll-shot-list-for-creators',
  title: 'A B-Roll Shot List for Creators Who Film Alone',
  description:
    'Capture useful B-roll with a reusable shot list, a desk-tutorial example, and a file naming routine that makes solo video editing easier.',
  keyword: 'b roll shot list',
  publishAt: '2027-02-19T14:00:00Z',
  answer:
    'B-roll is supporting footage that shows the action, object, or setting your main explanation refers to. Plan it around the sentences that need visual proof, then record a wide view, a close detail, and the result while the setup is still available.',
  shareLine: 'Film the shots your explanation needs.',
  body: `
## Start from the explanation

Write a rough voiceover before making a shot list. Underline every sentence that mentions an action or visible detail. "I moved the light" needs a shot of the move or the difference. "This was frustrating" might work better with your face than an unrelated montage.

The purpose is not to hide every talking-head cut. Supporting footage should make the viewer understand something faster or believe what you are showing.

## Copy this six-shot list

| Shot | What it establishes | Desk tutorial example |
|---|---|---|
| Wide view | Where the work happens | Desk, window, and camera position |
| Medium action | What you are doing | Moving the lamp beside the desk |
| Close detail | The important adjustment | Lamp angle and distance |
| Point of view | What the user sees | Phone screen with the framing |
| Before and after | What changed | Same object under both setups |
| Finished result | What success looks like | Clean final talking-head frame |

Record a little stillness before and after each action so you have room to cut. Keep movements deliberate and repeatable. If the action cannot be repeated, capture a safe wider view first rather than risking the only take for a close-up.

## Film efficiently when you are alone

Lock the camera in a stable position and check focus on the subject, not an empty background. Record all shots needing one setup before moving the phone. Repeating one movement from different distances often gives you enough coverage for an explanation.

For a task involving heat, sharp tools, heights, or traffic, keep the filming setup outside the working area. A shot is optional; safe control of the task is not. Use a separate demonstration if recording the real task would split your attention.

You do not need a drawer full of generic coffee pours. Build a small library of footage you actually explain: your workspace, common tools, and repeatable steps.

## Label footage for the next edit

Use names such as "lamp-position-before" and "lamp-position-result" rather than relying on camera numbers. Keep the original clip and exported video in separate folders. Add a note if a shot contains a date, customer information, or a product version that will become outdated.

During editing, remove a supporting shot if it contradicts the narration or makes small details impossible to see. For vertical videos, check the [safe-zone guide](/blog/safe-zones-tiktok-reels-shorts) before placing important text over your footage.

Add this shot list to your [weekly content calendar](/blog/solo-creator-content-calendar) so B-roll becomes a planned task instead of an editing emergency.
`,
  faq: [
    {
      question: 'Can I reuse B-roll in several videos?',
      answer:
        'Yes, if it still represents what you are explaining and you have the rights to use it. Avoid reusing footage that suggests a different date, customer, or result.',
    },
    {
      question: 'Should I film B-roll before or after the main video?',
      answer:
        'Record difficult-to-repeat actions while they happen. For a repeatable tutorial, film the main explanation first and use it to identify the supporting shots you still need.',
    },
  ],
};
