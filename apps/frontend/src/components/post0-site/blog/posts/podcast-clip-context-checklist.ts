import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const podcastClipContextChecklist: Post0BlogPost = {
  slug: 'podcast-clip-context-checklist',
  title: 'A Context Checklist Before Publishing a Podcast Clip',
  description:
    'Check podcast excerpts for missing questions, removed qualifications, unclear pronouns, misleading titles, and guest permissions before publishing.',
  keyword: 'podcast clip editing',
  publishAt: '2027-03-08T14:00:00Z',
  answer:
    "Before you post a podcast clip, listen to 2 minutes before and after it, then run five checks: is the question included, does the answer finish, is a caveat cut off, would the speaker agree with the title, and are names and numbers right. It takes about 5 minutes a clip. Log each clip's timestamps and checks, so you can show your working if a guest asks.",
  shareLine: 'Listen two minutes either side, then five checks.',
  body: `
## Listen beyond the timestamps

A 45-second clip can say the opposite of what the speaker meant if the next sentence was "but that only works if...". Before cutting, listen from 2 minutes before the start to 2 minutes after the end. That's about 5 minutes per clip.

## Run five checks

| Check | Question | Example of a fail |
|---|---|---|
| 1. The question | Does the clip include what was asked, or make it clear? | An answer of "absolutely not" with no question |
| 2. A complete answer | Does the speaker finish the point? | Cut at "the first thing is..." |
| 3. The caveat | Was there an "unless" or "for us" just after? | "Quit your job" without "once you have 6 months saved" |
| 4. The title | Would the speaker agree with the title and the on-screen text? | Title says "never", speaker said "rarely" |
| 5. Facts | Are names, numbers and products spelled and stated right? | Caption reads "$5M" when the speaker said "$500K" |

If a clip fails check 3, add the caveat as on-screen text, or extend the clip.

## Treat the title like the edit

Most viewers read the title and on-screen text before they hear a word. Use the speaker's own scope. If they said "in my experience with small teams", the title can't say "every company".

## Keep necessary uncertainty

"I think", "probably" and "for us" often get trimmed to make a clip punchier. Leave them in when they change the meaning. A guest who's quoted as more certain than they were is less likely to share the clip, and less likely to come back.

## Keep a review log

| Clip | Episode time | Checks passed | Reviewer | Posted |
|---|---|---|---|---|
| Guest on pricing | 23:10 to 24:05 | 5 of 5 | Host | Mar 9 |
| Guest on hiring | 41:30 to 42:20 | 4 of 5, caveat added as text | Host | Mar 11 |

Share the clip with the guest before it goes out, using the [guest promotion kit](/blog/podcast-guest-promotion-kit). A 24-hour look catches most mistakes.
`,
  faq: [
    {
      question: "Do I need the guest's approval for every clip?",
      answer:
        'Not always, but sending clips 24 hours before posting catches mistakes and makes guests more likely to share them.',
    },
    {
      question: 'How long should the context check take?',
      answer:
        'About 5 minutes per clip: 2 minutes either side of it, plus the five checks.',
    },
    {
      question: 'What if the best part depends on a caveat?',
      answer:
        'Keep the caveat. Extend the clip, or put it on screen as text. A misleading clip costs more trust than it earns in views.',
    },
  ],
};
