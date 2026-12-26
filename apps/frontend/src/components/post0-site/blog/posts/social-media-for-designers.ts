import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const socialMediaForDesigners: Post0BlogPost = {
  slug: 'social-media-for-designers',
  title:
    'Social Media for Designers: Explain Your Decisions Without Exposing Client Work',
  description:
    'Make useful designer videos with fictional briefs, layout comparisons, process explanations, and honest portfolio context for potential freelance clients.',
  keyword: 'social media for designers',
  publishAt: '2027-02-15T14:00:00Z',
  answer:
    'Show one design decision per video: the problem, two options, and why you chose one. When client work is under NDA, use a made-up brief and label it as a sample. Before posting any screen recording, check it for client names, emails and file names. Three short videos a week from one recording session is enough to show how you think.',
  shareLine: 'One design decision per video.',
  body: `
## Start from a task, not decoration

A speed-run of a pretty poster shows skill, but it doesn't tell a client how you'd solve their problem. Start from a task they'd recognize: "The sign-up button was getting lost on mobile." Then show what you changed and why.

| Video | What to show | Seconds |
|---|---|---|
| 1. The problem | The original screen, with the issue circled | 5 to 10 |
| 2. Two options | Option A and option B side by side | 15 to 20 |
| 3. The decision | The chosen one, and the reason in one sentence | 10 to 15 |
| 4. The result | Before and after, full screen | 5 |

About 35 to 50 seconds.

## Use a made-up brief when you need to

Most client work can't be shown, and some can't be shown for months. Write a fictional brief that matches the work you want: "A local bakery wants online pre-orders to feel as friendly as the shop." Put "Sample project, not a client" on screen in the first 2 seconds.

## Keep comparisons fair

When you show "before" and "after", change one thing at a time, and use the same content in both. Don't put the old version in grey placeholder text and the new one with real photos, because that makes the change look bigger than it is.

## Check what the screen recording shows

Screen recordings leak more than you think. Before you post, pause on every frame and look for:

| Where | What can leak |
|---|---|
| Tabs and bookmarks | Client names, internal tools |
| The layers panel | File names like "Acme_Rebrand_CONFIDENTIAL" |
| Comments in the design file | Teammates' names, client feedback |
| Notifications | Messages popping up mid-recording |
| Prototype URLs | Links someone could open |

Record in a separate design file that holds only the sample, with Do Not Disturb on.

## Make the next step fit

End with one action that matches the video: "I do landing page reviews for small shops. Link in bio." A portfolio page that lists your services, your process and a starting price saves you a call with every visitor who isn't a fit.

For a weekly posting plan that fits around client work, see [social media for freelancers](/blog/social-media-for-freelancers).
`,
  faq: [
    {
      question: 'Can I post client work after the project ends?',
      answer:
        "Only if your contract allows it, or the client agrees in writing. Many clients say yes after their launch. Ask early, and note the date they're happy for you to post.",
    },
    {
      question: 'Will people steal my design ideas?',
      answer:
        'A decision video shows your reasoning, not a file anyone can copy. Clients hire the reasoning.',
    },
    {
      question: 'Should I show Figma, or only the final design?',
      answer:
        'Show both: the final for the result, and a short clip of the working file for the process. Clean the file first.',
    },
  ],
};
