import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const switchInstagramToProfessionalAccount: Post0BlogPost = {
  slug: 'switch-instagram-to-professional-account',
  title: 'How to Switch to a Professional Account on Instagram (and Why)',
  description:
    'Switch to a free Instagram professional account in Settings under account type and tools. Creator vs Business, what you gain, and what changes.',
  keyword: 'how to switch to professional account on instagram',
  publishAt: '2026-11-27T14:00:00Z',
  answer:
    'Open your profile, tap the menu, go to Settings and activity, then Account type and tools, and tap Switch to professional account. Choose a category, then Creator or Business. It is free, you can switch back, and you need it to schedule Reels or let apps post for you.',
  shareLine: 'Free, two minutes, and needed for scheduling.',
  body: `
## Steps

1. Go to your profile and tap the menu (three lines) at the top right.
2. Tap **Settings and activity**, then **Account type and tools**.
3. Tap **Switch to professional account** and follow the screens.
4. Pick the category that describes you, such as Video creator or Artist.
5. Choose **Creator** or **Business**.

The labels move slightly between app versions; if you do not see them, search “professional” in Settings.

## Creator or Business?

| | Creator | Business |
|---|---|---|
| Best for | Individuals, influencers, artists | Shops, brands, services |
| Posting through apps (API) | Yes | Yes |
| Contact buttons | Yes | Yes, with more options |

For a solo creator, **Creator** is usually the right choice.

## What you get

- **Insights**: reach, watch time and who your followers are.
- **Scheduling** of Reels and posts inside Instagram.
- **Posting from apps**: Instagram only lets third-party apps publish to professional accounts. This is why every scheduler asks you to switch.

## What changes

- A private account becomes public when you switch.
- Your profile can show a category label (you can hide it).

You can switch back to a personal account at any time in the same menu.

## Next

With a professional account you can [schedule Reels](/blog/how-to-schedule-instagram-reels) and post the same video to TikTok and Shorts in one step. See [how to post one video to all three](/guides/post-one-video-to-tiktok-instagram-youtube).
`,
  faq: [
    {
      question: 'Is an Instagram professional account free?',
      answer: 'Yes. Switching costs nothing, and you can switch back.',
    },
    {
      question: 'Does a professional account get less reach?',
      answer:
        'Instagram has not said so. Reach depends on the content and how people respond to it.',
    },
  ],
  sources: [
    {
      label: 'Instagram Help: set up a professional account',
      url: 'https://help.instagram.com/502981923235522',
    },
    {
      label: 'Meta: Instagram Platform content publishing',
      url: 'https://developers.facebook.com/docs/instagram-platform/content-publishing',
    },
  ],
};
