import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const turnClientQuestionsIntoContent: Post0BlogPost = {
  slug: 'turn-client-questions-into-content',
  title:
    'Turn Client Questions into Useful Content Without Sharing Private Details',
  description:
    'Build an educational content backlog from recurring questions with a privacy filter, an anonymized example, and a clear method for writing standalone answers.',
  keyword: 'client questions content ideas',
  publishAt: '2027-02-08T14:00:00Z',
  answer:
    "Collect the questions clients ask, strip out anything that identifies them, and answer the general version in a short video. Run each one through a three-part filter: is it common, is it safe to answer publicly, and can you answer it in under 2 minutes? Use a made-up example instead of the client's own situation. One question a week gives you 52 videos a year.",
  shareLine: 'Answer the question, not the client.',
  body: `
## Capture the question underneath

A client asks: "Should my son drop chemistry before his exams in May?" That's private and specific. The general question underneath is: "How do you decide whether to drop a subject close to exams?" That one you can answer publicly.

Keep a note on your phone. After each session, call or email, write down one question in general form. It takes about 30 seconds.

## The filter: three checks

| Check | Keep if | Drop or rewrite if |
|---|---|---|
| Common | At least 2 or 3 clients have asked something like it | Only one person would ever ask it |
| Safe | No name, school, company, date or detail could identify them | A client could recognize their own situation |
| Short | You can answer it fully in under 2 minutes | The honest answer is "it depends on 10 things" |

Anything a client told you in confidence stays out, even when it's generalized. If in doubt, ask them, or leave it.

## Turn one question into a lesson

Fill in this row for each question you keep:

| Field | Example (a tutor) |
|---|---|
| General question | How do I make revision more focused? |
| Audience | Students starting to review a topic |
| Teaching point | Pick one topic and one way to test yourself on it |
| Made-up example | "Maya" has 45 minutes on Tuesday: 30 on equations, 15 on 5 practice questions |
| Limit | This doesn't replace support for a learning difficulty |

Label the made-up example on screen ("example student") so nobody thinks it's a real client.

## Write it and check it

1. Write the answer in the [educational video script template](/blog/educational-video-script-template): problem, example, explanation, practice, recap.
2. Read it once as the original client would. If they'd think "that's me", change more details.
3. Record it with a week's other questions in one sitting.

## Make collecting a habit

| When | What |
|---|---|
| After each client conversation | Write 1 general question in your note |
| Friday | Run the week's questions through the filter, and keep 1 to 3 |
| Monthly | Look at which videos brought new inquiries, and collect more like them |

At 1 question a week that's 52 videos a year, all on topics real clients care about.
`,
  faq: [
    {
      question:
        "Do I need a client's permission to answer their question publicly?",
      answer:
        'Not if you answer only the general version with no identifying detail. If the question itself would identify them, ask first or leave it out.',
    },
    {
      question: 'What if I only get a few questions a week?',
      answer:
        'One good question a week is enough for one video. Add questions from comments, your intake form, and what you wondered about when you started.',
    },
    {
      question: 'Should I use real client stories?',
      answer:
        'Only with written permission and the details changed. A clearly labelled made-up example teaches the same point with no risk.',
    },
  ],
};
