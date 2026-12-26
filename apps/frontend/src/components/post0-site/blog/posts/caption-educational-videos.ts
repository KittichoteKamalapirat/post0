import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const captionEducationalVideos: Post0BlogPost = {
  slug: 'caption-educational-videos',
  title: 'How to Caption Educational Videos So the Lesson Stays Clear',
  description:
    'Review educational video captions for names, numbers, timing, contrast, and technical terms, with a practical checklist for a solo teacher or coach.',
  keyword: 'captions for educational videos',
  publishAt: '2027-03-31T14:00:00Z',
  answer:
    'Caption every educational video, and check by hand the words that carry the lesson: numbers, units, names, technical terms and negatives like "don\'t". Keep captions separate from teaching labels (the step names or formulas on screen), and keep both inside the safe zone. In a 2019 Verizon Media and Publicis survey of 5,616 US adults, 80% said they were more likely to finish a video when captions were available.',
  shareLine: 'Check the words that carry the lesson, by hand.',
  body: `
## Keep captions and teaching labels apart

Educational videos often have two kinds of on-screen text. Treat them differently:

| Type | What it is | Where | Stays on screen |
|---|---|---|---|
| Captions | What you say, word for word | Lower middle, inside the safe zone | 1 to 2 seconds per line |
| Teaching labels | Step names, formulas, key terms | Top third, or beside the thing they label | As long as the step lasts |

If captions and labels share a spot, viewers lose both. Keep them in different places, and out of the app's buttons. See the [safe zones guide](/blog/safe-zones-tiktok-reels-shorts).

## Check the words that carry meaning

Auto-captions get most words right and miss the ones that matter most in a lesson. Check these by hand on every video:

| Word type | Common auto-caption error | Example |
|---|---|---|
| Numbers | "15" heard as "50" | "Simmer for 15 minutes" |
| Units | "mg" and "g" mixed up | "500 mg" |
| Negatives | "can" and "can't" | "You can't skip this step" |
| Technical terms | Spelled like everyday words | "Mitosis" as "my toes is" |
| Names | Misspelled | A tool, author or place |

## Edit the speech before styling the text

Long sentences make long captions. If a caption needs 3 lines, re-record or trim the sentence. Aim for 1 or 2 short lines, about 5 to 8 words each.

## Check how it looks

- Contrast: white text with a dark outline or a semi-dark box, readable on any background.
- Size: at least about 60 px tall in a 1080-wide frame, so it's readable at arm's length.
- Timing: a line appears with the words, not before.
- Mute test: watch the whole video muted. Can you still follow the lesson?

## Keep a corrected transcript

Save the corrected captions as an SRT file with the video. YouTube accepts uploaded caption files. You can also paste the transcript into a blog post or a lesson page, and you'll have it ready if you re-edit the video later.
`,
  faq: [
    {
      question: 'Are auto-captions good enough for educational videos?',
      answer:
        'As a first draft. Check numbers, units, negatives, technical terms and names by hand, because those are the words auto-captions miss most.',
    },
    {
      question: 'How long should a caption line be?',
      answer:
        'About 5 to 8 words, one or two lines at a time, so a viewer can read it while watching.',
    },
    {
      question: 'Should I caption if I already have on-screen labels?',
      answer:
        'Yes. Labels show the key points; captions carry everything you say. Many people watch muted.',
    },
  ],
  sources: [
    {
      label:
        '3Play Media: Verizon Media and Publicis find viewers want captions (2019)',
      url: 'https://www.3playmedia.com/blog/verizon-media-and-publicis-media-find-viewers-want-captions/',
    },
  ],
};
