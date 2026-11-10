import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const coachingContentBoundaries: Post0BlogPost = {
  slug: 'coaching-content-boundaries',
  title: 'How to Set Boundaries in Coaching and Educational Content',
  description:
    'Explain what a short lesson can and cannot do with examples of scope statements, fictional scenarios, and safer ways to answer personal audience questions.',
  keyword: 'educational content boundaries',
  publishAt: '2027-04-09T14:00:00Z',
  answer:
    'State who the lesson is for, the conditions under which it applies, and when someone needs individualized help. Use specific limits in the explanation rather than relying on a generic disclaimer to correct an overbroad promise.',
  shareLine: 'Teach clearly about where the advice stops.',
  body: `
## Put the boundary beside the advice

A lesson that says "always do this" followed by "results may vary" is still difficult to interpret. Explain the actual condition: "For a first draft, this checklist helps you organize the conversation; a workplace dispute may need your organization's formal process."

The boundary should help the viewer decide, not merely protect the creator. A person needs to know whether the example resembles their situation and what would make the advice inappropriate.

## Rewrite broad claims

| Broad statement | More useful framing |
|---|---|
| This fixes every difficult conversation | This gives you an opening for a routine feedback discussion |
| Everyone should use this study method | Try this for checking recall of material you have already studied |
| This is the only way to price your work | Here are factors to consider for this type of project |
| One session changes everything | Here is what we can cover in an initial session |

These are writing examples, not a substitute for the professional rules governing a specific subject. Medical, legal, financial, and other regulated areas require their own review.

## Use fictional scenarios carefully

A fictional example lets you teach without exposing a client. Label it clearly and keep the details plausible. Do not attach invented results or call it a case study if no such case occurred.

If a real story is necessary, obtain appropriate permission and assess whether people can still be identified from context. Permission to provide a service is not the same as permission to use a story in marketing.

## Handle personal questions without improvising a diagnosis

A viewer may post a sensitive question in a public comment. Acknowledge the general concern without requesting additional private information in the thread. Explain the limits of what you can responsibly answer publicly and point to an appropriate next step.

You can turn the general topic into a future lesson using the [client-question workflow](/blog/turn-client-questions-into-content). Do not reproduce the comment if doing so would expose or embarrass the person.

## Check the opening and caption together

A careful explanation can be undermined by an exaggerated headline. Review the title, spoken hook, on-screen text, caption, and closing request as one message. Make sure the strongest claim is supported by what you actually teach.

If viewers repeatedly misunderstand the scope, rewrite the lesson. Adding another line of small text is less useful than changing the sentence that creates the misunderstanding.
`,
  faq: [
    {
      question: 'Can a disclaimer make any educational claim acceptable?',
      answer:
        'No. The underlying explanation still needs to be accurate and appropriately limited. A broad claim is better rewritten than contradicted in fine print.',
    },
    {
      question: 'Should I answer personal questions in comments?',
      answer:
        'Answer only within your competence and the limits of a public setting. Avoid collecting sensitive details or presenting general content as an individualized assessment.',
    },
  ],
};
