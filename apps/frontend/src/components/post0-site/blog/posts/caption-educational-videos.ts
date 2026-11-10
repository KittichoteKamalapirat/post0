import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const captionEducationalVideos: Post0BlogPost = {
  slug: 'caption-educational-videos',
  title: 'How to Caption Educational Videos So the Lesson Stays Clear',
  description:
    'Review educational video captions for names, numbers, timing, contrast, and technical terms, with a practical checklist for a solo teacher or coach.',
  keyword: 'captions for educational videos',
  publishAt: '2027-03-31T14:00:00Z',
  answer:
    'Use captions to represent the spoken lesson accurately, then add only the extra labels needed to understand the example. Review automatic transcription manually, especially for technical terms, numbers, and words that change the meaning of the instruction.',
  shareLine: 'Make the words support the lesson.',
  body: `
## Separate captions from teaching labels

Captions follow the speech and include speaker identification and meaningful non-speech sounds when those are needed to understand the lesson. A teaching label identifies a diagram, step, or important distinction. If both fill the same space, the viewer may struggle to decide what to read.

Keep captions close enough to the action to follow comfortably, but clear of essential details and interface controls. Use the [safe-zone guide](/blog/safe-zones-tiktok-reels-shorts) as a starting reference, then check the actual preview on each destination.

## Review the words that carry the meaning

Automatic transcription can produce a fluent sentence that is wrong. A missing "not," a misplaced decimal point, or a confused subject term can reverse the lesson. Names, formulas, units, and specialized vocabulary deserve a deliberate review.

| Check | Example of a consequential error |
|---|---|
| Negation | "Do not tighten" becomes "do tighten" |
| Numbers | 0.5 becomes 5 |
| Units | Millimeters become centimeters |
| Subject terms | A technical word becomes a common similar-sounding word |
| Speaker attribution | A learner question appears to be the teacher's instruction |

Read the export while listening to the speech. Then watch silently to make sure the explanation remains understandable and the text stays on screen long enough to read.

## Edit the speech before decorating the text

If a sentence is too dense to caption comfortably, simplify the script or slow the delivery. Rapid word-by-word animation does not make a complicated explanation easier to understand by itself.

Use emphasis sparingly. Highlighting every noun makes nothing stand out. One important term or contrast may be enough, especially when the viewer also needs to inspect a demonstration.

## Check the visual conditions

Use readable text and strong contrast against changing footage. A caption that is visible over a dark shirt may disappear when a white sheet of paper enters the frame. Preview the entire clip, not just the first frame.

Do not use color alone to distinguish correct and incorrect answers. Label them in words or use another clear visual distinction. Keep essential text away from the edges so a crop does not remove part of the answer.

## Keep a corrected transcript

Save the final wording with the lesson. It helps you revise a future version and identify whether an error came from the script or the caption tool. For more complex material, offer an accessible written explanation alongside the video where appropriate.

The [W3C caption guidance](https://www.w3.org/WAI/media/av/captions/) explains the role of captions in accessible media. A short-video style choice should not make the information harder to follow.
`,
  faq: [
    {
      question: 'Are automatic captions enough?',
      answer:
        'They are a useful draft, but review them manually. Errors in numbers, technical vocabulary, and negation can materially change an educational explanation.',
    },
    {
      question: 'Should I put every key point on screen at once?',
      answer:
        'Usually a sequence is easier to follow. Show the relevant label when you explain it and avoid competing blocks of text.',
    },
  ],
  sources: [
    {
      label: 'W3C captions guidance',
      url: 'https://www.w3.org/WAI/media/av/captions/',
    },
  ],
};
