import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';

export const changeYoutubeShortsThumbnail: Post0BlogPost = {
  slug: 'change-youtube-shorts-thumbnail',
  title: 'How to Change a YouTube Shorts Thumbnail (Before and After Upload)',
  description:
    'Pick a frame as your YouTube Shorts thumbnail in the YouTube app, before or after upload, or upload a custom image in YouTube Studio on a computer. Step by step.',
  keyword: 'how to change youtube shorts thumbnail',
  publishAt: '2026-11-11T14:00:00Z',
  answer:
    'In the YouTube app, tap the thumbnail on the final upload screen and pick a frame, or later go to Your videos, tap More on the Short, then Edit. To use your own image instead of a frame, open YouTube Studio on a computer; custom Shorts thumbnails need a verified account.',
  shareLine: 'Pick a frame in the app, or upload an image in Studio.',
  body: `
## Two kinds of Shorts thumbnail

| Option | Where | Notes |
|---|---|---|
| Choose a frame from the video | YouTube app (phone) | Before or after upload. Not available in Studio. |
| Upload a custom image | YouTube Studio on a computer | Account must be verified. 9:16 recommended. |

## Pick a frame before you upload (YouTube app)

1. Tap **Create**, then **Short**, and record or add your video.
2. Go to the final upload screen and tap **Edit** on the thumbnail of your video.
3. Drag along the timeline and select the frame you want.
4. Tap **Done**, then upload.

## Change it after upload (YouTube app)

1. Open the YouTube app and go to your channel, then **Your videos**.
2. Find the Short, tap **More** (the three dots), then **Edit**.
3. Select a new frame as the thumbnail and tap **Done**.

YouTube notes that frame thumbnails can only be edited in the YouTube app, not in YouTube Studio.

## Upload a custom image (computer)

1. Sign in to YouTube Studio on a computer and open **Content**, then the **Shorts** tab.
2. Open the Short and click the edit icon.
3. Under **Thumbnail**, click **Upload file** and choose your image. Use a 9:16 vertical image.
4. Click **Save**.

If you do not see the option, verify your account first (YouTube asks for a phone number).

## Does the thumbnail matter for Shorts?

In the Shorts feed, viewers see the video itself, not the thumbnail. Thumbnails matter on your channel page, in search and when Shorts are shown in grids. A clear frame with a face or a short title helps there. Keep text in the center so it survives being cropped in different views.

## Related

See the right [YouTube Shorts size and aspect ratio](/blog/youtube-shorts-size-aspect-ratio) and [how long Shorts can be](/blog/how-long-can-youtube-shorts-be).
`,
  faq: [
    {
      question: 'Why can’t I change my Shorts thumbnail in YouTube Studio?',
      answer:
        'Picking a frame is only available in the YouTube app. YouTube Studio on a computer lets you upload a custom image instead, if your account is verified.',
    },
    {
      question: 'What size should a Shorts thumbnail be?',
      answer: 'YouTube recommends a 9:16 aspect ratio for uploaded Shorts thumbnails.',
    },
  ],
  sources: [
    {
      label: 'YouTube Help: create YouTube Shorts (select a thumbnail)',
      url: 'https://support.google.com/youtube/answer/10343433',
    },
    {
      label: 'YouTube Help: add video thumbnails',
      url: 'https://support.google.com/youtube/answer/72431',
    },
  ],
};
