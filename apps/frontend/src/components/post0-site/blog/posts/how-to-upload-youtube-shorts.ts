import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const howToUploadYoutubeShorts: Post0BlogPost = {
  slug: 'how-to-upload-youtube-shorts',
  title: 'How to Upload Shorts on YouTube from Your Phone or Computer',
  description:
    'Step-by-step: upload a YouTube Short from the YouTube app or YouTube Studio on a computer, plus the settings that decide whether your video counts as a Short.',
  keyword: 'how to upload shorts on youtube',
  publishAt: '2026-11-13T14:00:00Z',
  answer:
    'On your phone, open the YouTube app, tap Create, then Upload a video, pick a vertical clip of 3 minutes or less, add a title and tap Upload. On a computer, open YouTube Studio, click Create, then Upload videos. Any square or vertical video up to 3 minutes is treated as a Short automatically.',
  shareLine: 'From the YouTube app or YouTube Studio, step by step.',
  body: `
## Before you upload

Your video becomes a Short if it is:

- **3 minutes or shorter**, and
- **square or vertical** (1080×1920 is ideal).

Anything else is uploaded as a regular video. Check a file with the [video spec checker](/tools/video-spec-checker) if you are not sure.

## From the YouTube app

1. Open the YouTube app and tap **Create** (the plus button).
2. Tap **Upload a video** and choose your clip. If it is longer than 3 minutes, tap **Edit into a Short** to cut a section.
3. Tap **Next** to open the editor, where you can add music, text or filters. Tap **Next** again.
4. Add a title (up to 100 characters) and choose who can see it.
5. Choose the audience setting (made for kids or not) and tap **Upload**.

Want to pick the thumbnail? On the final screen you can choose a frame; see [how to change a Shorts thumbnail](/blog/change-youtube-shorts-thumbnail).

## From the YouTube Studio app

Tap **Create**, then **Upload a video**, select the file, add the details and tap **Upload Short**.

## From a computer

1. Sign in to YouTube Studio.
2. Click **Create** in the top-right corner, then **Upload videos**.
3. Select a square or vertical file up to 3 minutes. You can upload up to 15 at a time; click **Edit draft** on each to finish its details.
4. Add the title, description and audience setting, choose visibility, and publish or schedule.

## Write a title that works in search

Shorts titles show in search and on your channel. Describe what happens in plain words, for example “3 ways to fold a T-shirt in 10 seconds”, rather than only hashtags.

## Posting the same video to TikTok and Reels

The same vertical file works on TikTok and Instagram Reels. Instead of uploading three times, you can [post one video to all three at once](/guides/post-one-video-to-tiktok-instagram-youtube).
`,
  faq: [
    {
      question: 'Do I need to add #Shorts to the title?',
      answer: 'No. YouTube classifies square or vertical videos up to 3 minutes as Shorts automatically.',
    },
    {
      question: 'Can I upload a Short from a computer?',
      answer: 'Yes. In YouTube Studio, click Create, then Upload videos, and choose a vertical or square file of 3 minutes or less.',
    },
  ],
  sources: [
    {
      label: 'YouTube Help: upload YouTube Shorts',
      url: 'https://support.google.com/youtube/answer/12779649',
    },
    {
      label: 'YouTube Help: Shorts up to 3 minutes',
      url: 'https://support.google.com/youtube/answer/15424877',
    },
  ],
};
