import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const educationalVideoSeriesPlan: Post0BlogPost = {
  slug: 'educational-video-series-plan',
  title: 'How to Plan an Educational Video Series Without Repeating Yourself',
  description:
    'Build a six-part teaching series with distinct learning outcomes, prerequisites, recap lines, and a simple way to connect standalone lessons.',
  keyword: 'educational video series',
  publishAt: '2027-04-23T14:00:00Z',
  answer:
    "Plan an educational series as a path: list what a beginner can't do yet, put the steps in order, and give each episode one skill. Six episodes of 60 to 90 seconds each is a manageable first series. Each episode should make sense on its own, with a 5-second recap at the start. Film them in one or two sessions, in whatever order is easiest to set up.",
  shareLine: 'One skill per episode, each one watchable alone.',
  body: `
## Map the learner's path

Write down where the learner starts and where they should end. Then list the skills in between, in the order they need them.

Example: from "never made bread" to "baked a sandwich loaf".

## Use this six-episode example

| Episode | One skill | Length | Ends with |
|---|---|---|---|
| 1 | Measuring flour by weight | 60 s | "Why a cup isn't a cup" |
| 2 | Mixing and the windowpane test | 75 s | Dough that stretches thin |
| 3 | First rise: how to tell it's done | 60 s | The poke test |
| 4 | Shaping a loaf | 90 s | A tight log in the tin |
| 5 | Baking: temperature and time | 60 s | 200°C, about 35 minutes (example) |
| 6 | Common mistakes and fixes | 90 s | Dense, flat or pale loaves |

Episodes stay short. In Guo, Kim and Rubin's study of 6.9 million edX video sessions, median engagement time topped out at about 6 minutes, so a short series of single-skill lessons fits how people watch.

## Make each episode work alone

Most viewers will find episode 4 first. Help them:

| Seconds | Part |
|---|---|
| 0 to 3 | "Part 4 of 6: shaping a loaf." |
| 3 to 8 | Recap in one line: "Your dough has doubled from part 3." |
| 8 to end | The skill, using the [educational video script template](/blog/educational-video-script-template) |
| Last 3 s | "Part 5: baking." |

## Film in production order

You don't have to film in episode order. Group by setup:

- Session 1, at the counter: episodes 1, 2 and 4.
- Session 2, at the oven, with a loaf made earlier: episodes 3, 5 and 6.

Two sessions of about 90 minutes each covers it.

## Review the whole series

Before posting, watch all six in a row. Check for skipped steps, repeated explanations, and terms used before they're explained. Post one or two a week, and pin a playlist or a "start here" video.
`,
  faq: [
    {
      question: 'How many episodes should an educational series have?',
      answer:
        'Five to eight is manageable for a first series. Six is a good start.',
    },
    {
      question: 'How long should each episode be?',
      answer:
        '60 to 90 seconds for one skill on short-video apps. Split anything longer.',
    },
    {
      question: 'Do viewers watch in order?',
      answer:
        "Many don't. Start each episode with its part number and a one-line recap, so it works alone.",
    },
  ],
  sources: [
    {
      label:
        'Guo, Kim and Rubin: How video production affects student engagement (2014)',
      url: 'https://up.csail.mit.edu/other-pubs/las2014-pguo-engagement.pdf',
    },
  ],
};
