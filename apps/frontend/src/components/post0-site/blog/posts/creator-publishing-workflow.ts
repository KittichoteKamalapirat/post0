import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';

export const creatorPublishingWorkflow: Post0BlogPost = {
  slug: 'creator-publishing-workflow',
  title: 'A Creator Publishing Workflow That Catches Missing Posts',
  description:
    'Use a final-file checklist, per-platform settings review, and live-link log to publish short videos without confusing scheduled, failed, and published posts.',
  keyword: 'social media publishing workflow',
  publishAt: '2026-12-23T05:03:00Z',
  answer:
    'Treat publishing as its own lane after the edit. Watch the final export once, check five things for every destination (account, caption, privacy, time and crop), then publish or schedule. Open each post afterwards to confirm it went live. If one destination fails, retry only that one. Give every video a status of ready for review, scheduled, published or needs attention, never just "done".',
  shareLine: 'A finished edit is not a finished post.',
  body: `
## Two lanes, not one checklist

| Lane | Steps | Done when |
|---|---|---|
| Production | 1. Film, 2. Edit, 3. Watch the export | You have one approved file |
| Publishing | 1. Check each destination, 2. Publish or schedule, 3. Check it went live, 4. Retry only what failed | Every destination has a live link |

A single "done" box hides which lane a video is in. Use four statuses instead:

- **Ready for review:** the export is approved, nothing is scheduled yet.
- **Scheduled:** every destination has a time.
- **Published:** every destination has a live link saved.
- **Needs attention:** at least one destination failed or looks wrong.

## Watch the export once, on a phone

Play the actual file, not the editing timeline. Listen for clipped audio, read every caption and check the first and last second. Keep a copy without a watermark. A video saved from TikTok carries one, and Instagram has said watermarked Reels from other apps are less discoverable. See [how to post a TikTok without the watermark](/blog/post-tiktok-without-watermark).

## Check five things per destination

| Check | What goes wrong | Example |
|---|---|---|
| Account | Two profiles with similar names | Posting to @studio.test instead of @studio |
| Caption | Text copied from another app | "Link in bio" on YouTube, which has no bio link |
| Privacy | The setting doesn't match the post | A TikTok left on "Only me" |
| Time | A local time read as another time zone | 9 AM Bangkok scheduled as 9 AM UTC, which is 4 PM in Bangkok |
| Crop | Text sits under the app's buttons | A caption hidden behind the TikTok sidebar |

Run the file through the [video spec checker](/tools/video-spec-checker) first. It checks size and length, but it can't see your account settings.

If a tool's posts keep coming out private, that is often the platform's rule, not your setting. TikTok restricts every post from an app that hasn't passed its Content Posting API audit to private. YouTube locks videos uploaded through unaudited API projects created after July 28, 2020 to private.

## Check it went live, then retry only what failed

After the post time, open each destination and copy the live link into your log. If the result is unclear, look at the account before you press publish again. A timeout doesn't prove nothing was posted, and posting twice is worse than waiting a minute.

If 1 of 3 destinations fails, write down the error, fix that one issue, and retry only that post. Don't resend the video to all three. In Post0, each channel reports back on its own, so a failed Threads post can be retried without touching the TikTok that already went out.

## Keep it short enough to use every time

This list takes about 5 minutes per video. Post0 sends one finished video to TikTok, Instagram Reels and YouTube Shorts, including several accounts on the same platform. See the [FAQ](/faq) for current limits and [pricing](/pricing) for scheduling.
`,
  faq: [
    {
      question: 'Is a scheduled post the same as a published post?',
      answer:
        'No. Scheduled means a post is set to go out. Check each destination after the time, and save the live link once it is there.',
    },
    {
      question: "What should I do if I can't tell whether a post went out?",
      answer:
        "Open the account before you retry. If the post is there, save the link. If it isn't, use the tool's status or error message to decide what to fix.",
    },
    {
      question:
        'Why did my scheduled TikTok or YouTube video come out private?',
      answer:
        'Check the privacy setting first. If it was public, the tool may not be audited: TikTok makes posts from unaudited tools private, and YouTube locks uploads from unaudited API projects created after July 28, 2020 to private.',
    },
  ],
  sources: [
    {
      label: 'TikTok for Developers: Content Posting API, get started',
      url: 'https://developers.tiktok.com/doc/content-posting-api-get-started',
    },
    {
      label: 'YouTube Data API: videos.insert',
      url: 'https://developers.google.com/youtube/v3/docs/videos/insert',
    },
    {
      label:
        'Tubefilter: Instagram makes Reels with a TikTok watermark less discoverable (2021)',
      url: 'https://tubefilter.com/2021/02/10/instagram-reels-with-tiktok-watermark-less-discoverable/',
    },
  ],
};
