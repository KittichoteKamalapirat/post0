import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const turnClientQuestionsIntoContent: Post0BlogPost = {
  slug: 'turn-client-questions-into-content',
  title:
    'Turn Client Questions into Useful Content Without Sharing Private Details',
  description:
    'Build an educational content backlog from recurring questions with a privacy filter, an anonymized example, and a clear method for writing standalone answers.',
  keyword: 'client questions content ideas',
  publishAt: '2027-02-08T14:00:00Z',
  answer:
    "Collect recurring questions, remove identifying details, and turn each one into a general lesson with an original example. Use the question to identify the teaching need, not as permission to publish a client's story or private conversation.",
  shareLine: 'Use the question. Protect the person.',
  body: `
## Capture the underlying question

After a call, write the general issue in your own words. A private conversation about one named employee's performance might become "How do I give specific feedback?" The content opportunity is the recurring problem, not the distinctive details that make the story recognizable.

Keep the original private notes in the appropriate client system. Your content backlog should not contain copied emails, account numbers, health information, confidential screenshots, or details that identify someone indirectly.

## Apply a privacy and scope filter

Before developing an idea, ask:

- Can I explain this without revealing who asked?
- Is the question general enough to answer without personal context?
- Am I qualified to explain it in public?
- Would a fictional example teach the point just as well?

If the answer depends on a particular person's circumstances, explain the factors to consider rather than pretending to give a universal answer. Some questions belong in a private professional conversation, not a short video.

## Turn one question into a complete lesson

Suppose a tutoring student asks why their revision feels unproductive. A public video could show a fictional study plan with too many topics and no practice questions. Explain one change, show the revised plan, and give viewers a small action to try.

Do not say "a student asked me yesterday" if that context could identify the person. You can simply introduce the general problem. Do not invent an endorsement or claim that the example led to a particular grade.

| Backlog field | Example |
|---|---|
| General question | How do I make revision more focused? |
| Audience | Students beginning a topic review |
| Teaching point | Choose one topic and one way to check understanding |
| Original example | A fictional evening study plan |
| Boundary | This does not replace individual learning support |

## Write and review the answer

Use an [educational script](/blog/educational-video-script-template): problem, example, explanation, practice, recap. Check whether your answer truly addresses the question or drifts into promoting your service.

Keep any sensitive case study out of the draft until you have the necessary permission and review. Changing a name is not a complete privacy process.

## Build a repeatable collection habit

Set aside a short review at the end of the week. Group repeated questions, select one useful lesson, and discard notes that are too personal to generalize. Over time, this produces a backlog grounded in real demand without publishing anyone's private information.

Use the questions you receive after publication to refine the lesson. If viewers repeatedly misunderstand the same sentence, improve that explanation before making more videos on adjacent topics.
`,
  faq: [
    {
      question: 'Can I quote a client question directly?',
      answer:
        'Only when you have appropriate permission and the quote is suitable to publish. In many cases, a general question written in your own words is enough.',
    },
    {
      question: 'Does removing a name make a story anonymous?',
      answer:
        'Not necessarily. Occupation, location, timing, screenshots, and unusual circumstances can still identify someone.',
    },
  ],
};
