import type { Metadata } from 'next';
import {
  A,
  H2,
  H3,
  OL,
  P,
  Post0Article,
  Table,
  UL,
} from '@post0/frontend/components/post0-site/post0-article';
import { POST0_GUIDES } from '@post0/frontend/components/post0-site/post0-guides';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { POST0_SAFE_SPEC } from '@post0/frontend/components/post0-site/post0-video-specs';
import {
  POST0_FREE,
  POST0_PRO_PLANS,
} from '@post0/frontend/components/post0-site/post0-site.config';

const guide = POST0_GUIDES.find(
  (item) => item.slug === 'post-one-video-to-tiktok-instagram-youtube'
)!;
const path = `/guides/${guide.slug}`;
const description =
  'How to post the same video to TikTok, Instagram Reels and YouTube Shorts at once, by hand or with an app, without watermarks or failed uploads.';

export const metadata: Metadata = post0PageMetadata({
  title: guide.title,
  description,
  path,
});

const answerText =
  'Export one 1080×1920 MP4 under 3 minutes, write one caption, then publish that original file to TikTok, Instagram Reels and YouTube Shorts. You can upload it in each app by hand (about 10–15 minutes) or use a cross-posting app such as Post0 to send it to all three in one step, now or at a scheduled time.';

const faq = [
  {
    question: 'Is it bad to post the same video on TikTok, Reels and Shorts?',
    answer:
      'No. Posting your own video natively on each platform is normal. What hurts reach is a watermark from another app, a wrong aspect ratio, or a caption that ignores the platform. Upload the original file and adjust the caption per platform.',
  },
  {
    question: 'Can I post to TikTok, Instagram and YouTube from my phone at once?',
    answer:
      'Not with the official apps, which post to one platform each. A cross-posting app like Post0 lets you pick the video once on your iPhone and publish it to all three.',
  },
  {
    question: 'Should I post at the same time on every platform?',
    answer:
      'It is fine to post at the same time. If your audiences peak at different hours, schedule each platform separately; the video can stay the same.',
  },
  {
    question: 'Do I need a business account?',
    answer:
      'Instagram only allows apps to publish to Professional (Creator or Business) accounts. Switching is free in Instagram’s settings. TikTok and YouTube work with personal accounts.',
  },
];

export default function CrossPostGuide() {
  return (
    <Post0Article
      path={path}
      section={{ label: 'Guides', path: '/guides' }}
      title={guide.title}
      description={description}
      answer={<p>{answerText}</p>}
      answerText={answerText}
      updatedOn={guide.updatedOn}
      faq={faq}
      sources={[
        {
          label: 'TikTok content sharing guidelines',
          url: 'https://developers.tiktok.com/doc/content-sharing-guidelines',
        },
        {
          label: 'Meta: Instagram Platform content publishing',
          url: 'https://developers.facebook.com/docs/instagram-platform/content-publishing',
        },
        {
          label: 'YouTube Help: Shorts up to 3 minutes',
          url: 'https://support.google.com/youtube/answer/15424877',
        },
      ]}
    >
      <H2 id="before">Before you start</H2>
      <P>Three things save you from failed uploads later:</P>
      <UL
        items={[
          <>
            <strong>Export once, at {POST0_SAFE_SPEC.resolution}.</strong> Use{' '}
            {POST0_SAFE_SPEC.format}, {POST0_SAFE_SPEC.frameRate}, 3 minutes or
            less. Full limits are in the{' '}
            <A href="/guides/tiktok-reels-shorts-video-specs">
              TikTok vs Reels vs Shorts specs guide
            </A>
            .
          </>,
          <>
            <strong>Keep the original file.</strong> Never download your TikTok
            to repost it; the watermark follows it to Instagram and YouTube.
          </>,
          <>
            <strong>Switch Instagram to a Professional account</strong> if you
            want any app to post for you. It is free.
          </>,
        ]}
      />

      <H2 id="by-hand">Option 1: Post it by hand</H2>
      <P>
        Free, and fine if you post once or twice a week. Expect 10–15 minutes
        per video.
      </P>
      <OL
        items={[
          'Open TikTok, upload the video, write the caption, choose who can see it and whether comments, Duets and Stitches are on, then post.',
          'Open Instagram, create a Reel from the same file, paste the caption, pick a cover, and share.',
          'Open YouTube, tap Create → Upload a video, choose the file, add a title of up to 100 characters and a description, choose visibility, and upload.',
          'Check each app a few minutes later to confirm the post finished processing.',
        ]}
      />

      <H2 id="with-app">Option 2: Use a cross-posting app</H2>
      <P>
        Better if you post several times a week. Here is how it works in Post0;
        other apps follow similar steps.
      </P>
      <OL
        items={[
          'Connect TikTok, Instagram and YouTube once with each platform’s official sign-in. No passwords are shared.',
          'Choose the video from your phone.',
          'Write one caption. Adjust it per platform if you like, and add the YouTube title.',
          'Review the settings each platform requires, such as TikTok’s privacy and disclosure choices.',
          'Post now, or pick a time to schedule.',
          'See the result for each platform separately, and retry only the one that failed.',
        ]}
      />

      <H3>Which way is right for you?</H3>
      <Table
        head={['', 'By hand', 'Cross-posting app']}
        rows={[
          ['Cost', 'Free', `Post0: ${POST0_FREE.videosPerMonth} videos a month free, then ${POST0_PRO_PLANS[0].price}/month`],
          ['Time per video', '10–15 minutes', '1–2 minutes'],
          ['Scheduling', 'Only in some apps, one at a time', 'All platforms at once'],
          ['Best for', '1–2 posts a week', '3 or more posts a week'],
        ]}
      />

      <H2 id="captions">Adapt the caption, not the video</H2>
      <UL
        items={[
          'TikTok: lead with the hook in the first line; 3–5 relevant hashtags is plenty.',
          'Instagram: the first line shows before “more”, so put the point there.',
          'YouTube Shorts: the title does the work. Keep it under 100 characters and describe what happens.',
        ]}
      />

      <H2 id="mistakes">Common mistakes</H2>
      <UL
        items={[
          'Posting a 16:9 video: YouTube will not treat it as a Short.',
          'Going over 3 minutes: fine for Reels, but it will not be a Short and may exceed your TikTok limit.',
          'Reusing a downloaded TikTok with its watermark.',
          'Assuming a scheduled post went out without checking each platform.',
        ]}
      />
      <P>
        Comparing tools? See <A href="/compare/post-bridge">Post0 vs Post Bridge</A>,{' '}
        <A href="/compare/buffer">Post0 vs Buffer</A> and{' '}
        <A href="/compare/repurpose-io">Post0 vs Repurpose.io</A>.
      </P>
    </Post0Article>
  );
}
