import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const evergreenVideoBacklog: Post0BlogPost = {
  slug: 'evergreen-video-backlog',
  title: 'How to Build an Evergreen Video Backlog for Busy Weeks',
  description:
    'Create a small reserve of useful short videos with an expiration check, a five-topic starter list, and a simple system for finding the right clip later.',
  keyword: 'evergreen content ideas',
  publishAt: '2027-03-29T14:00:00Z',
  answer:
    'An evergreen video backlog is a reserve of finished or nearly finished clips that remain useful beyond a specific event. Build it from recurring audience questions, label anything that can expire, and use it to protect busy weeks without publishing outdated advice.',
  shareLine: 'Keep a useful reserve, not a forgotten folder.',
  body: `
## Define what can stay useful

Evergreen does not mean permanently correct. A video about framing a demonstration may last longer than a tutorial showing an app's current menu, but both still need review. Prices, dates, availability, laws, and platform interfaces are obvious expiration risks.

Choose questions people ask repeatedly. "How do I keep a phone steady for a tabletop shot?" is a stronger reserve topic than "What I think about today's announcement." Keep timely commentary in a separate list so it does not accidentally become emergency filler.

## Build a five-video reserve

| Type | Example | Check before reuse |
|---|---|---|
| Beginner answer | What is B-roll? | Are examples still relevant? |
| Demonstration | How I position a desk lamp | Does the result match the explanation? |
| Decision aid | Tripod or stable shelf? | Are safety conditions clear? |
| Common mistake | Why the product is out of focus | Is the camera advice still accurate? |
| Process story | What I check before exporting | Has the workflow changed? |

These are starting prompts. Replace them with subjects from your [content pillars](/blog/content-pillars-for-solo-creators). A reserve should serve the audience you want now, not preserve every topic you have ever covered.

## Store the context with the file

Give each video a short record: working title, viewer question, file location, captions, rights notes, last reviewed date, and reason it might expire. Label it "ready" only when the file and required publishing details are available.

Keep finished exports separate from rough cuts. A file called "final-final-2" is difficult to trust when you are rushing. A title such as "tabletop-focus-demo-approved" and a dated record is easier to check.

## Use a reserve slot deliberately

When a planned shoot fails, pick a reserve clip that fits the week's subject. Review it with fresh eyes. Check dates and claims, watch the exported file, and adapt the caption to the current context. Do not describe old footage as something that happened today.

Publish the reserve clip, then create a replacement when you have capacity. You do not need a giant library. Enough for one or two disrupted weeks may solve the problem without adding a second production job.

## Notice when the backlog is telling you something

If you never use a clip, it may be hard to publish for a reason: weak topic, unclear opening, or outdated information. Fix or archive it. If you constantly exhaust the reserve, your normal calendar may exceed your capacity.

Review the backlog alongside your [weekly calendar](/blog/solo-creator-content-calendar). The useful measure is how often it helps you publish something worthwhile, not how many unused files it contains.
`,
  faq: [
    {
      question: 'Is an evergreen backlog the same as reposting old videos?',
      answer:
        'No. It can include unpublished finished videos as well as older material you deliberately update. Always check whether the content and context still hold.',
    },
    {
      question: 'How large should my reserve be?',
      answer:
        'Start with enough for one disrupted week. Expand only if you can keep the clips reviewed and easy to find.',
    },
  ],
};
