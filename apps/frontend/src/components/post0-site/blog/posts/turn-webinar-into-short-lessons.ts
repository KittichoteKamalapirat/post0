import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const turnWebinarIntoShortLessons: Post0BlogPost = {
  slug: 'turn-webinar-into-short-lessons',
  title: 'Turn One Webinar into Standalone Short Lessons',
  description:
    'Find useful webinar excerpts, restore missing context, and turn each clip into a complete short lesson with a selection worksheet and review process.',
  keyword: 'repurpose webinar content',
  publishAt: '2027-05-10T14:00:00Z',
  answer:
    'List the webinar\'s teaching points from the transcript, score each on whether it stands alone, and cut the best 4 to 6 into 45 to 90 second lessons. Re-record a new 3-second opening for each instead of using "so, as I was saying". Crop slides so the text is readable on a phone, and post them a few days apart with different jobs: a tip, a mistake, a demo and a question.',
  shareLine: 'Pick the points that stand alone, then rebuild the opening.',
  body: `
## Start with the teaching points

Open the transcript and list each point the webinar teaches, with timestamps. A 60-minute webinar often has 8 to 12. Ignore the intro, housekeeping and the pitch.

## Use a selection sheet

| Point | Timestamp | Stands alone? | Visual? | Length | Pick |
|---|---|---|---|---|---|
| "Why most budgets fail in month 2" | 08:40 | Yes | Slide with one chart | 70 s | Yes |
| "Set up the sheet" | 15:20 | Needs the earlier slide | Screen share | 4 min | Re-record shorter |
| "The 3 categories everyone forgets" | 27:05 | Yes | List slide | 55 s | Yes |
| Q&A: "What about irregular income?" | 49:30 | Yes | Talking head | 80 s | Yes |
| Recap | 55:00 | Repeats earlier points | Slide | 2 min | No |

All points and times are examples. Pick 4 to 6 that stand alone and run under 90 seconds.

## Rebuild the opening

Webinar clips usually start mid-thought. Record a new first line for each, to camera or as a voiceover:

| Original start | New 3-second opening |
|---|---|
| "So, as I said, the next thing is..." | "Most budgets fail in month 2. Here's why." |
| "Great question, Sam, thanks." | "If your income changes every month, try this." |

## Make the visuals readable

Slides made for a laptop screen are too small on a phone.

- Crop to the part of the slide that matters, and zoom in.
- Put the key line as large text, at least about 60 px tall in a 1080-wide frame.
- Reframe the speaker to vertical, or use the slide full-screen with captions.
- Remove attendee names and faces from any gallery view.

## Post a sequence with different jobs

| Day | Lesson | Job |
|---|---|---|
| 1 | Why budgets fail | Tip |
| 3 | The 3 forgotten categories | List |
| 6 | Irregular income | Answer to a real question |
| 9 | Sheet setup, re-recorded in 75 s | Demo |

End each with one next step: the full replay, or the next webinar. Use a [publishing workflow](/blog/creator-publishing-workflow) to schedule all four in one sitting.
`,
  faq: [
    {
      question: 'How many short lessons can I get from one webinar?',
      answer:
        'Usually 4 to 6 that stand on their own, from a 60-minute webinar.',
    },
    {
      question: "Can I use attendees' questions?",
      answer: "Yes, but rephrase them and don't show names, faces or the chat.",
    },
    {
      question: 'Do I need to re-record anything?',
      answer:
        'Usually a new opening line for each clip, and any demo that ran longer than 90 seconds.',
    },
  ],
};
