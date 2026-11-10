import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const educationalVideoScriptTemplate: Post0BlogPost = {
  slug: 'educational-video-script-template',
  title: 'An Educational Video Script Template for One Clear Lesson',
  description:
    'Write a concise educational video with a five-part script, a worked language-learning example, and a review checklist that keeps one lesson focused.',
  keyword: 'educational video script',
  publishAt: '2027-01-25T14:00:00Z',
  answer:
    'Build an educational short video around one learning outcome: identify the problem, show an example, explain the key step, let the viewer try it, and restate the result. Write for what someone can do after watching, rather than how much information you can fit into the clip.',
  shareLine: 'One lesson, one visible outcome.',
  body: `
## Choose a small learning outcome

"Understand photography" cannot fit in one short lesson. "Recognize when a backlit face needs a different camera position" can. A useful outcome contains an action: identify, compare, rewrite, calculate, or demonstrate.

Write that outcome before choosing a hook. If you cannot show how the viewer would use the lesson, the topic may need to be narrower.

## Copy this script structure

| Part | Prompt | Language-learning example |
|---|---|---|
| Problem | What goes wrong? | This sentence sounds like a direct translation |
| Example | What does the viewer see? | Show the original and a natural alternative |
| Explanation | What is the key distinction? | Explain the phrase used for this situation |
| Practice | What can the viewer try? | Offer a second sentence with a pause |
| Recap | What should they remember? | Repeat the pattern and its context |

The example is an author-created teaching structure, not a claim that every subject follows identical learning rules. Adapt it to your topic and the level of your audience.

## Draft the spoken version

Start with the exact sentence you would say to one student: "For this kind of request, this phrase sounds more natural." Show the example while explaining it. Cut background history unless it changes the answer.

Read the script aloud. Replace long written sentences with shorter spoken ones. Remove an extra point if you need to rush to fit it. The goal is a useful lesson, not a dense voiceover.

For visual subjects, write a separate shot note beside each sentence. If you say "notice the difference here," the viewer should be able to see what "here" means on a phone screen.

## Give the practice a real answer

If you ask the viewer to solve something, provide the solution and a short reason. Do not make an external signup the only way to discover whether they understood the lesson.

A separate worksheet can deepen the practice. Explain its contents and whether it requires an email address. The video should still deliver its original promise.

## Review before recording

Check factual accuracy, audience level, and whether the example has exceptions. Use captions for the spoken explanation, but keep on-screen labels short enough to read. Proofread names, symbols, and technical vocabulary manually.

Plan several lessons using the same structure and record them in a [batch session](/blog/batch-film-short-videos). Consistent production makes it easier to concentrate on teaching quality instead of inventing a new edit for every lesson.
`,
  faq: [
    {
      question: 'How much should I teach in one short video?',
      answer:
        'Choose one action or distinction that can be demonstrated completely. If the explanation requires several independent ideas, make separate lessons with clear connections.',
    },
    {
      question: 'Should the script sound formal?',
      answer:
        'Use the language your learner needs to understand the idea. Read it aloud and remove phrases you would not naturally say in a teaching conversation.',
    },
  ],
};
