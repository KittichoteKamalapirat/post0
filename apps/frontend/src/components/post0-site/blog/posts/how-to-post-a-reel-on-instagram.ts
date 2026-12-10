import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const howToPostAReelOnInstagram: Post0BlogPost = {
  slug: 'how-to-post-a-reel-on-instagram',
  title: 'How to Post a Reel on Instagram: Tap +, Then Reel',
  description:
    'How to post a Reel on Instagram from your phone: add a video, edit, write the caption, choose a cover and share. Plus the settings worth checking first.',
  keyword: 'how to post a reel on instagram',
  publishAt: '2026-12-14T14:00:00Z',
  answer:
    'Open Instagram, tap +, choose Reel, and pick your video or record one. Add audio or text if you want, tap Next, write a caption with up to 5 hashtags, choose a cover, and tap Share. Use a 1080×1920 vertical video for the best result.',
  shareLine: 'From video to shared Reel in six steps.',
  body: `
## Steps

1. Open Instagram and tap **+** at the bottom (or swipe right from the feed), then choose **Reel**.
2. Pick a video from your gallery, or hold the record button to film.
3. Trim the clip and add audio, text, stickers or effects. Tap **Next**.
4. Write the caption. Put the point of the video in the first line, because only that line shows before “more”. Add up to five hashtags.
5. Tap **Edit cover** to choose a frame or add an image from your camera roll. Keep the important part in the center so it survives the profile grid crop.
6. Check the extra options (tag people, location, audience), then tap **Share**.

## Before you post

- **Size:** 1080×1920, 9:16. See the [Instagram Reels size guide](/blog/instagram-reels-size).
- **Length:** up to 3 minutes for most accounts. See [how long Reels can be](/blog/how-long-can-instagram-reels-be).
- **Safe zone:** keep text away from the bottom and right edge. See [safe zones for Reels, TikTok and Shorts](/blog/safe-zones-tiktok-reels-shorts).
- **No watermark:** upload your original file, not a TikTok download.

## Post later instead

With a professional account you can schedule the Reel in the same flow. See [how to schedule a Reel](/blog/how-to-schedule-instagram-reels).

## Posting the same video to TikTok and Shorts

If the Reel also goes to TikTok and YouTube, you can post it to all three in one step with a cross-posting app. See [how to post one video to all three](/guides/post-one-video-to-tiktok-instagram-youtube).
`,
  faq: [
    {
      question: 'Why can’t I post a Reel?',
      answer:
        'Update the Instagram app, check the video is not too long for your account, and try a standard MP4 file. HEVC files from some phones can fail on older devices.',
    },
    {
      question: 'Can I post a Reel from a computer?',
      answer:
        'Yes. On instagram.com, click Create and upload a video; vertical videos are shared as Reels.',
    },
  ],
  sources: [
    {
      label: 'Meta: official Instagram API collection (Reels specs)',
      url: 'https://www.postman.com/meta/workspace/instagram/documentation/23987686-9386f468-7714-490f-9bfc-9442db5c8f00',
    },
  ],
};
