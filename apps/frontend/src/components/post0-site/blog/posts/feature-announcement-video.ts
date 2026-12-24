import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const featureAnnouncementVideo: Post0BlogPost = {
  slug: 'feature-announcement-video',
  title: 'How to Announce a Feature with a Useful Short Video',
  description:
    'Replace a feature list with a short video that explains the user problem, shows the new behavior, and names availability and limits accurately.',
  keyword: 'feature announcement video',
  publishAt: '2027-04-02T14:00:00Z',
  answer:
    'Announce a feature by showing the task it makes easier, not the feature name. Use four parts in 30 to 60 seconds: the old way (5 s), the new way on screen (20 to 40 s), who gets it and on which plan (5 s), and where to try it (5 s). Record on the released version, and write a caption that still makes sense in 6 months.',
  shareLine: 'Show the task it makes easier, on the shipped version.',
  body: `
## Translate the internal change

Your team calls it "bulk scheduler v2". Users care about what they can now do. Rewrite the change as a sentence a user would say:

| Internal name | What the user gets |
|---|---|
| "Bulk scheduler v2" | "Schedule a week of videos in one go" |
| "OAuth refresh fix" | "You stay connected without logging in again" |
| "New calendar view options" | "See which account each post goes to" |

## Use a four-part explanation

| Part | Seconds | Example |
|---|---|---|
| 1. The old way | 5 | "Scheduling 5 videos meant 5 separate uploads." |
| 2. The new way | 20 to 40 | Screen recording: drag 5 files, pick days, schedule |
| 3. Who gets it | 5 | "On all plans, from today." |
| 4. Where to try it | 5 | "New post, then Add files." |

## Show the smallest complete workflow

Show one task from start to finish, not a tour of every option. If the feature has settings, mention them in one line: "You can also change the time for each one." Follow the [screen recording checklist](/blog/screen-recording-product-demo-checklist) for a clean demo account and readable text.

## Write a caption that stays useful

The caption will be read long after launch week. Instead of "NEW! Just dropped!", write what it does and where it is.

Example: "Schedule a week of videos at once. Open New post, then Add files. Works on web and phone."

Add the date if the feature may change: "As of April 2027".

## End with a fitting next step

For current users, point to where the feature is in the app. For people who don't use the product yet, link to a page that explains it. One next step per video. For the bigger picture, see [founder-led video marketing](/blog/founder-led-video-marketing).
`,
  faq: [
    {
      question: 'How long should a feature announcement video be?',
      answer:
        '30 to 60 seconds for one feature: the old way, the new way, who gets it, and where to find it.',
    },
    {
      question: 'Should I record before release?',
      answer:
        'Record on the version users will get, as close to release as possible. Buttons often move in the last days.',
    },
    {
      question: 'Should I announce small features?',
      answer:
        'If it changes a task users do often, yes. Group tiny fixes into a monthly update video instead.',
    },
  ],
};
