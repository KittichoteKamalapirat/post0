import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const educationalVideoScriptTemplate: Post0BlogPost = {
  slug: 'educational-video-script-template',
  title: 'An Educational Video Script Template for One Clear Lesson',
  description:
    'Write a concise educational video with a five-part script, a worked language-learning example, and a review checklist that keeps one lesson focused.',
  keyword: 'educational video script',
  publishAt: '2027-01-25T14:00:00Z',
  answer:
    'Script one small lesson in five parts: the problem, an example, the key explanation, a practice prompt and a one-line recap. Aim for 60 to 90 seconds, and never more than 6 minutes. In a study of 6.9 million video sessions on edX, the median time students spent watching was at most 6 minutes, however long the video was.',
  shareLine: 'One lesson, five parts, under 6 minutes.',
  body: `
## Pick a lesson small enough to finish

"Learn Spanish" is a course. "Stop saying 'estoy excitado' when you mean you're looking forward to something" is a lesson. Write the outcome as one sentence that starts with "After this video, the viewer can...". If you need "and", split it into two videos.

## Why short wins

Guo, Kim and Rubin studied 6.9 million video-watching sessions across 4 edX courses (2014). The median engagement time was at most 6 minutes, whatever the video's length, and shorter videos were much more engaging. They recommended chunks of under 6 minutes. For TikTok, Reels and Shorts, keep it under 3 minutes so one file fits all three.

## Copy this script

| Part | Prompt | Seconds | Language-learning example |
|---|---|---|---|
| 1. Problem | What goes wrong? | 5 to 10 | "'Estoy excitado' sounds like a direct translation, and it means something else." |
| 2. Example | What does the viewer see? | 15 to 20 | On screen: the wrong sentence, crossed out, then "Tengo muchas ganas de..." |
| 3. Explanation | What's the key difference? | 15 to 25 | "Excitado is about physical arousal. For 'looking forward to', use tener ganas de." |
| 4. Practice | What can the viewer try? | 10 to 15 | "How would you say 'I'm looking forward to the weekend'? Pause now." |
| 5. Recap | What should they remember? | 5 | "Tener ganas de, plus what you're looking forward to." |

That's 50 to 75 seconds.

## Write it to be said out loud

- Keep one idea per sentence, and under about 15 words.
- Read it aloud once. Cut every word you stumble over.
- Put every key term on screen as text. In a 2019 Verizon Media and Publicis survey, 69% of US adults said they watch video with the sound off in public.

## Give the practice a real answer

After the pause, show the answer: "Tengo muchas ganas del fin de semana." A practice prompt with no answer leaves the viewer unsure whether they got it right, and that's the moment they swipe away.

## Check before you record

| Check | Pass if |
|---|---|
| One outcome | The "after this video" sentence has no "and" |
| Example first | The viewer sees the problem before the explanation |
| Accurate | A fluent speaker or a reference checked the example |
| Practice answered | The answer appears on screen |
| Fits 3 minutes | The draft reads aloud in under 3 minutes |

Record a week of lessons in one sitting with the [batch filming guide](/blog/batch-film-short-videos).
`,
  faq: [
    {
      question: 'How long should an educational video be?',
      answer:
        'As long as one lesson needs, ideally 60 to 90 seconds for social media, and under 6 minutes anywhere. A large edX study found median watch time stopped growing past about 6 minutes.',
    },
    {
      question: 'Should I read from a script?',
      answer:
        'Write the script, then record from bullet points or a teleprompter app. Reading word for word on camera often sounds flat. The script makes sure the five parts are all there.',
    },
    {
      question: 'What if my topic is too big for one video?',
      answer:
        "Split it into a numbered series, where each part teaches one complete outcome. Don't cut one explanation in half just to make a 'part 2'.",
    },
  ],
  sources: [
    {
      label:
        'Guo, Kim and Rubin: How video production affects student engagement (2014)',
      url: 'https://up.csail.mit.edu/other-pubs/las2014-pguo-engagement.pdf',
    },
    {
      label:
        '3Play Media: Verizon Media and Publicis find viewers want captions (2019)',
      url: 'https://www.3playmedia.com/blog/verizon-media-and-publicis-media-find-viewers-want-captions/',
    },
  ],
};
