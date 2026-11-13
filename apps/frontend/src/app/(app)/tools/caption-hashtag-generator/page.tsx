import type { Metadata } from 'next';
import {
  A,
  H2,
  P,
  Post0Article,
  Table,
} from '@gitroom/frontend/components/post0-site/post0-article';
import { post0PageMetadata } from '@gitroom/frontend/components/post0-site/post0-site.schema';
import { CaptionHashtagGenerator } from '@gitroom/frontend/components/post0-site/caption-hashtag-generator';
import {
  CAPTION_LIMITS_CHECKED_ON,
  POST0_CAPTION_LIMITS,
} from '@gitroom/frontend/components/post0-site/post0-video-specs';

const path = '/tools/caption-hashtag-generator';
const title = 'Free Caption and Hashtag Generator for TikTok, Reels and Shorts';
const description =
  'Turn a video topic into caption hooks and a few relevant hashtags, then check the caption against TikTok, Instagram and YouTube limits. Free, no signup.';

export const metadata: Metadata = post0PageMetadata({
  title,
  description,
  path,
});

const limits = POST0_CAPTION_LIMITS;
const number = (value: number) => value.toLocaleString('en-US');

const answerText = `Type what your video is about to get caption hooks and hashtags built from your topic, then check the caption against each platform. TikTok and Instagram captions allow ${number(
  limits.tiktokCaptionChars
)} characters, Instagram allows ${
  limits.instagramHashtags
} hashtags, and a YouTube Shorts title allows ${
  limits.youtubeTitleChars
} characters.`;

export default function CaptionHashtagGeneratorPage() {
  return (
    <Post0Article
      path={path}
      section={{ label: 'Free tools', path: '/tools' }}
      title={title}
      description={description}
      answer={<p>{answerText}</p>}
      answerText={answerText}
      updatedOn={CAPTION_LIMITS_CHECKED_ON}
      faq={[
        {
          question: 'How many hashtags should I use on TikTok?',
          answer:
            'Three to five that describe the video. The caption allows 2,200 characters, but what you say and show in the video matters more than the tags.',
        },
        {
          question: 'How many hashtags can I use on Instagram?',
          answer: `Up to ${limits.instagramHashtags}. Instagram is limiting the caption of a post or Reel to ${limits.instagramHashtags} hashtags.`,
        },
        {
          question: 'Do hashtags work on YouTube Shorts?',
          answer: `They help a little. YouTube shows up to three of your hashtags by the title, and ignores every hashtag on a video that has more than ${limits.youtubeMaxHashtags}. A clear title matters more.`,
        },
        {
          question: 'Does this use AI or show hashtag popularity?',
          answer:
            'No. Hooks come from proven templates and hashtags come from your own topic, so nothing you type leaves your browser. We do not show popularity numbers because no platform publishes them for free.',
        },
      ]}
      sources={limits.sources}
    >
      <CaptionHashtagGenerator />

      <H2>Caption and hashtag limits by platform</H2>
      <Table
        head={['Platform', 'Caption', 'Hashtags']}
        rows={[
          [
            'TikTok',
            `${number(limits.tiktokCaptionChars)} characters`,
            '3–5 relevant tags (no hard limit beyond the caption length)',
          ],
          [
            'Instagram Reels',
            `${number(limits.instagramCaptionChars)} characters`,
            `Up to ${limits.instagramHashtags}`,
          ],
          [
            'YouTube Shorts',
            `Title ${limits.youtubeTitleChars} characters, description ${number(
              limits.youtubeDescriptionBytes
            )} bytes`,
            `Up to 3 show by the title; more than ${limits.youtubeMaxHashtags} and all are ignored`,
          ],
        ]}
      />

      <H2>How to write a caption that works on all three</H2>
      <P>
        Put the point of the video in the first line, because every app cuts the
        caption after a line or two, and YouTube uses it as the title. Add one
        short call to action, then the hashtags at the end. Skip tags like #fyp
        or #viral: they describe every video, so they tell the app nothing about
        yours.
      </P>
      <P>
        If you post the same video everywhere, write one caption and adjust the
        hashtags per platform. See{' '}
        <A href="/guides/post-one-video-to-tiktok-instagram-youtube">
          how to post one video to TikTok, Instagram and YouTube
        </A>
        , and check the frame with the{' '}
        <A href="/tools/safe-zone-checker">safe zone checker</A> so the caption
        doesn’t cover your on-screen text.
      </P>
    </Post0Article>
  );
}
