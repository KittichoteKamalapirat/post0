import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const socialMediaForTutors: Post0BlogPost = {
  slug: 'social-media-for-tutors',
  title: 'Social Media for Tutors: Show How You Teach Without Showing Students',
  description:
    'Create useful tutor videos with original sample questions, a three-format plan, and privacy checks that demonstrate your teaching without exposing students.',
  keyword: 'social media for tutors',
  publishAt: '2027-03-05T14:00:00Z',
  answer:
    'Pick one learner (say, a Year 10 student stuck on simultaneous equations) and make videos that solve one problem the way you would in a session, out loud. Three formats cover most weeks: a worked problem, a common mistake fixed, and a parent-facing "how sessions work". Never show a real student, their work or their name. Put your subjects, levels, price and availability in one place.',
  shareLine: 'Show the reasoning, not the student.',
  body: `
## Choose the learner before the topic

"Maths tips" is too broad. Pick one learner you want more of: "Year 10 students who freeze on word problems", or "adults learning Spanish for a move abroad". Each video answers something that learner gets stuck on.

## Use three repeatable formats

| Format | What's on screen | Length | Who it's for |
|---|---|---|---|
| Worked problem | One problem solved on paper or a whiteboard, step by step | 45 to 90 s | Students |
| Common mistake | A wrong answer, why it's tempting, and the fix | 30 to 45 s | Students |
| How sessions work | Your setup, a typical hour, what you'll send home | 30 to 45 s | Parents and adult learners |

Two worked problems and one parent video a week is a sustainable plan.

## Show the reasoning out loud

The value of a tutor is the thinking, not the answer. Narrate the decision at each step: "I'm subtracting the equations because both have 2y, so y disappears." Keep each step on screen long enough to pause and copy.

Keep videos short and split by idea. In Guo, Kim and Rubin's study of 6.9 million edX video sessions, median engagement topped out at about 6 minutes, whatever the video's length. For a full script layout, see the [educational video script template](/blog/educational-video-script-template).

## Protect students at every stage

| Stage | Check |
|---|---|
| Choosing a problem | Write your own, or change the numbers from a student's homework |
| Filming | Only your hands and your paper. No student voice, face or screen |
| Editing | No names, school names or exam boards tied to a person |
| Comments | Don't confirm who your students are, even when asked |

If you tutor minors, follow your local safeguarding rules, and get written consent from a parent before any student appears, even anonymously.

## Make the service details easy to find

Put these on one page linked from your bio: subjects and levels, online or in person, price per session, available times, and how to book a first session. Add a link in video captions when the video fits the service.
`,
  faq: [
    {
      question: "Can I use a real student's homework in a video?",
      answer:
        "Not as is. Write your own problem, or change the numbers and wording so it can't be traced to a student.",
    },
    {
      question: 'How long should a tutoring video be?',
      answer:
        '45 to 90 seconds for one worked problem. A longer lesson should be split into short parts, one idea each.',
    },
    {
      question: 'Should I show my face?',
      answer:
        'It helps parents trust you, especially in the "how sessions work" video. Worked problems can be hands and paper only.',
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
