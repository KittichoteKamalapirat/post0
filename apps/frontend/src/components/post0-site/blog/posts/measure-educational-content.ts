import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const measureEducationalContent: Post0BlogPost = {
  slug: 'measure-educational-content',
  title: 'How to Measure Educational Content Beyond Views',
  description:
    'Review educational videos using comprehension signals, relevant questions, resource use, and suitable inquiries, with a simple monthly review table.',
  keyword: 'educational content metrics',
  publishAt: '2027-05-17T14:00:00Z',
  answer:
    'Measure whether educational content helps the intended audience understand and use an idea, alongside its reach. Track the questions it produces, the next actions it invites, and the effort needed to make it, while avoiding claims that engagement proves learning.',
  shareLine: 'Look for understanding, not just attention.',
  body: `
## Decide what the lesson is supposed to do

A beginner lesson may aim to clarify a concept. A course preview may help learners assess the teaching style. A service explanation may help suitable people inquire. These are different jobs, so one universal success score will be misleading.

Write the purpose beside the video before filming. It is easier to interpret the result when you know what you were trying to achieve.

## Use a small review table

| Purpose | Useful signal | Important limitation |
|---|---|---|
| Clarify a distinction | Viewers explain it correctly in replies | Commenters are a small, self-selected group |
| Encourage practice | People describe trying the exercise | Self-reports do not prove skill mastery |
| Provide a resource | Relevant visits or downloads | A download does not mean it was used |
| Explain a course | Questions about fit and prerequisites | Interest is not an enrollment |
| Invite service inquiries | Inquiries matching your scope | Attribution may be incomplete |

Views and retention still matter as attention signals. They do not independently establish that the viewer understood or benefited from the lesson.

## Read the questions closely

A repeated question can mean the topic is valuable, but it can also mean the explanation was unclear. Distinguish "How would this change in my situation?" from "What did that word mean?" The first may suggest a follow-up; the second may suggest a revision.

Keep examples of misunderstanding without storing identifying information unnecessarily. Use a general description such as "three people confused the two labels" rather than copying sensitive comments into your planning document.

## Compare like with like

Review similar lessons on the same platform over a comparable period. Note whether a video was promoted, shared by a large account, or tied to a timely event. Do not add platform view totals and describe the sum as unique learners.

For a small account, use the review to choose a practical test rather than claim statistical certainty. "Try a simpler example next time" is a reasonable decision even when the audience is too small for a reliable performance forecast.

## Decide what changes next month

Choose one improvement: narrow the learning outcome, show the example earlier, clarify a technical term, or make the resource easier to find. Keep the rest of the format stable enough to observe whether the change helps.

The [video review scorecard](/blog/creator-video-review-scorecard) can hold your notes. Make sure production effort is part of the review; a lesson that takes days to produce may be difficult to sustain even when it performs well.
`,
  faq: [
    {
      question: 'Do saves prove that people learned something?',
      answer:
        'No. A save suggests interest or possible future use. Use it as one signal alongside the actual questions and actions you observe.',
    },
    {
      question: 'What if I cannot track course enrollments back to a video?',
      answer:
        'Describe attribution as incomplete. Ask a voluntary source question or use appropriate campaign links where available, without presenting uncertain associations as proven conversions.',
    },
  ],
};
