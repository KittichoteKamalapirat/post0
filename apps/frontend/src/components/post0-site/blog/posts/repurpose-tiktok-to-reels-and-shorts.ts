import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const repurposeTiktokToReelsAndShorts: Post0BlogPost = {
  slug: 'repurpose-tiktok-to-reels-and-shorts',
  title: 'How to Repurpose TikToks for Instagram Reels and YouTube Shorts',
  description:
    'Turn your TikToks into Reels and Shorts the right way: use the original file, check length and shape, rewrite the caption per platform, and post to all three at once.',
  keyword: 'repurpose tiktok content',
  publishAt: '2027-01-04T14:00:00Z',
  answer:
    'Use the original video file, not a TikTok download, so there is no watermark. Keep it vertical and under 3 minutes so it fits Reels and Shorts, rewrite the caption for each platform (a title for YouTube, up to five hashtags for Instagram), and post it natively to each, by hand or with a cross-posting app.',
  shareLine: 'Original file, under 3 minutes, a caption per platform.',
  body: `
## Checklist

| Step | Why |
|---|---|
| Use the original file | TikTok downloads carry a watermark and are already compressed |
| 1080×1920 vertical | Fills the screen on all three; wider than square is not a Short |
| 3 minutes or less | Over 3 minutes is not a Short; Reels and TikTok also fit |
| Remove TikTok-only elements | Stickers like “link in bio” or TikTok text styles look out of place |
| Licensed music | TikTok sounds may not be available on Instagram or YouTube; add music in each app if needed |
| Rewrite the caption | Each platform reads text differently |

## Rewrite the text for each platform

- **TikTok:** hook in the first line, 3–5 hashtags. See [TikTok caption tips](/blog/tiktok-caption-tips).
- **Instagram Reels:** first line before “more”, up to five hashtags. See [how many hashtags to use](/blog/how-many-hashtags-on-instagram).
- **YouTube Shorts:** a title up to 100 characters that says what happens.

## Check the file once

Drop it into the [video spec checker](/tools/video-spec-checker). It tells you in your browser whether the file passes TikTok, Reels and Shorts.

## Post it

By hand, that is three uploads in three apps, about 10–15 minutes per video. A cross-posting app like Post0 lets you pick the file once, write the caption, adjust it per platform and post to all three now or on a schedule. Full walkthrough: [how to post one video to TikTok, Instagram and YouTube](/guides/post-one-video-to-tiktok-instagram-youtube).

## Should you post at the same time?

It is fine to post everywhere at once. If your audiences peak at different hours, schedule each platform at its own time; see [best time to post Shorts](/blog/best-time-to-post-youtube-shorts) and [best time to post Reels](/blog/best-time-to-post-reels).
`,
  faq: [
    {
      question: 'Does Instagram penalize TikTok reposts?',
      answer:
        'Instagram favours original content and has said watermarked Reels from other apps are less discoverable. Posting your original file avoids the issue.',
    },
    {
      question: 'Can I post old TikToks to Shorts?',
      answer:
        'Yes, if they are vertical and 3 minutes or less. Use the original file if you still have it.',
    },
  ],
};
