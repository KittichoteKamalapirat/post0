import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const podcastGuestPromotionKit: Post0BlogPost = {
  slug: 'podcast-guest-promotion-kit',
  title: 'What to Put in a Podcast Guest Promotion Kit',
  description:
    'Create a useful guest promotion kit with approved video files, accurate captions, episode links, credit details, and a copyable handoff message.',
  keyword: 'podcast guest promotion',
  publishAt: '2027-02-10T14:00:00Z',
  answer:
    "A podcast guest promotion kit should make sharing easy without making the guest rewrite the episode's marketing. Include a small number of approved clips, a specific description of each, accurate credits, the episode link, and clear release timing.",
  shareLine: 'Make sharing easy and optional.',
  body: `
## Send fewer, better assets

A folder with twenty exports and no explanation creates work for the guest. Choose one or two clips that represent them fairly and fit the people they serve. Identify the strongest starting option.

Use clear file names such as "episode-12-pricing-question-vertical-approved." Keep drafts out of the shared folder so the guest does not publish an outdated version by mistake.

## Include these essentials

| Item | Why it matters |
|---|---|
| Approved clip | Removes uncertainty about which version to use |
| One-line context | Explains the clip without requiring another review of the episode |
| Suggested caption | Provides a starting point the guest can adapt |
| Episode URL | Gives viewers a reliable destination |
| Guest and show credits | Prevents misspellings and incorrect handles |
| Release timing | Clarifies an embargo or the earliest sharing date |
| Usage note | Explains whether edits or paid promotion need separate permission |

Check the shared links in a signed-out browser. A private folder that works only for your account is not a usable handoff.

## Use a concise handoff message

An example you can adapt: "Thanks for joining the episode on planning a first product launch. The episode publishes Wednesday. This folder contains two approved vertical clips, captions you can change, and the episode link. The first clip explains the launch checklist; the second covers a mistake to avoid. Share either if it suits your audience. Please let me know before changing the excerpt itself so we can preserve the context."

Replace relative dates with the actual date and time zone in a real message. Do not imply the guest agreed to share unless that commitment exists.

## Agree on review expectations early

Decide before recording whether the guest reviews clips, how quickly feedback is expected, and who gives final approval. A guest may be comfortable with the episode but object to a context-free promotional excerpt.

Use the [clip selection guide](/blog/podcast-clips-for-social-media) to document source timestamps and preserve meaning. Permission to appear on the show should be assessed against the actual release and promotional arrangements.

## Keep a simple version log

When a correction arrives, replace the shared file and tell the guest which asset changed. Do not silently leave two competing "approved" versions in the folder. Record which versions were already published so you can correct the right destinations.

The purpose of a kit is to reduce coordination, not to transfer the show's marketing responsibility to the guest. Build a release plan that remains useful even when the guest is busy.
`,
  faq: [
    {
      question: "Should I write a caption in the guest's voice?",
      answer:
        'Offer a neutral suggested caption and invite them to adapt it. Do not imply a personal endorsement or opinion they have not expressed.',
    },
    {
      question: 'Can the guest edit the clip?',
      answer:
        'Agree on that explicitly. Cosmetic edits and changes that alter meaning are different, and paid advertising use may require separate permission.',
    },
  ],
};
