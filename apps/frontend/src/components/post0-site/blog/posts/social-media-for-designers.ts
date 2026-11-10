import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const socialMediaForDesigners: Post0BlogPost = {
  slug: 'social-media-for-designers',
  title:
    'Social Media for Designers: Explain Your Decisions Without Exposing Client Work',
  description:
    'Make useful designer videos with fictional briefs, layout comparisons, process explanations, and honest portfolio context for potential freelance clients.',
  keyword: 'social media for designers',
  publishAt: '2027-02-15T14:00:00Z',
  answer:
    "A designer can demonstrate judgment by explaining a specific decision and showing the alternatives. Use permitted client work or clearly labeled fictional briefs, and connect the design choice to the user's task rather than presenting taste as a universal rule.",
  shareLine: 'Show why the design choice helps.',
  body: `
## Start with a task, not a decoration

"I made this page look better" gives a potential client little basis for judgment. "I made the primary booking action easier to identify" explains a problem you can show.

Describe the audience, constraint, and intended action. Then demonstrate the decision. Keep the scope realistic: one short video can explain a hierarchy choice more clearly than an entire brand strategy.

## Use a fictional brief when needed

Create an original sample such as a class booking page for a fictional pottery studio. State that it is self-initiated work, not a commissioned project or measured case study.

| Video idea | What to compare | What to explain |
|---|---|---|
| Information hierarchy | Two arrangements of the same content | Which task should be easiest to find |
| Form clarity | Vague and specific field labels | What information the user needs to provide |
| Mobile layout | Desktop content adapted to a small screen | What changes when space is limited |
| Handoff process | A sample delivery checklist | What a client receives and can use |

Do not attach invented conversion lifts to the redesign. You can state an intended improvement and the reasoning without claiming it was measured.

## Keep comparisons fair

Use the same content and clearly explain the constraints. Avoid making the "before" version deliberately unusable so the "after" seems more impressive. A good explanation should survive a reasonable comparison.

When showing an existing public design for critique, consider rights, attribution, and professional context. An original sample often lets you teach the same point without turning another person's work into a spectacle.

## Review what the screen recording reveals

Use a clean file and workspace. Client names, private components, comments, unreleased screens, and browser tabs can appear briefly. Watch the exported video, including transitions and menus.

Describe the role you actually played. If a project involved research, writing, development, or other design contributors, credit them rather than implying you created every part.

## Make the next step relevant

A buyer watching a handoff explanation may want to see your service scope. A peer watching a layout comparison may want to discuss an alternative. Choose a next action that fits the intended audience.

Use the [freelancer plan](/blog/social-media-for-freelancers) to keep a balance between visible craft and practical hiring information. Good work becomes easier to choose when people understand how you approach it.
`,
  faq: [
    {
      question: 'Can a fictional project belong in a portfolio?',
      answer:
        'Yes, if it is clearly labeled and honestly describes your role and purpose. Do not invent a client, testimonial, or measured business outcome.',
    },
    {
      question: 'Should every design video show a dramatic before and after?',
      answer:
        'No. A small decision explained well can demonstrate more judgment than an exaggerated transformation.',
    },
  ],
};
