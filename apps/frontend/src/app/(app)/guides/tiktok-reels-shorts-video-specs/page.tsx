import type { Metadata } from 'next';
import {
  A,
  H2,
  P,
  Post0Article,
  Table,
  UL,
} from '@post0/frontend/components/post0-site/post0-article';
import { POST0_GUIDES } from '@post0/frontend/components/post0-site/post0-guides';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import {
  POST0_SAFE_SPEC,
  POST0_VIDEO_SPECS,
  VIDEO_SPECS_CHECKED_ON,
} from '@post0/frontend/components/post0-site/post0-video-specs';

const guide = POST0_GUIDES.find(
  (item) => item.slug === 'tiktok-reels-shorts-video-specs'
)!;
const path = `/guides/${guide.slug}`;
const description =
  'TikTok, Reels and YouTube Shorts video specs side by side: length, file size, resolution, aspect ratio, frame rate and caption limits, with sources.';

export const metadata: Metadata = post0PageMetadata({
  title: guide.title,
  description,
  path,
});

const [tiktok, reels, shorts] = POST0_VIDEO_SPECS;

const answerText = `Export one ${POST0_SAFE_SPEC.resolution} ${POST0_SAFE_SPEC.format} file at ${POST0_SAFE_SPEC.frameRate}, between 3 seconds and 3 minutes long and under ${reels.maxBytesLabel}. That one file meets the limits of TikTok, Instagram Reels and YouTube Shorts. The platforms mostly differ on maximum length (TikTok 3–10 minutes, Reels 15 minutes, Shorts 3 minutes), file size, and caption or title limits.`;

const faq = [
  {
    question: 'What size should a TikTok, Reel or Short be?',
    answer:
      '1080×1920 pixels, a 9:16 vertical frame. All three platforms recommend it, and it fills a phone screen without bars.',
  },
  {
    question: 'How long can a YouTube Short be?',
    answer:
      'Up to 3 minutes. Square or vertical videos uploaded after October 15, 2024 that are 3 minutes or shorter are treated as Shorts.',
  },
  {
    question: 'How long can an Instagram Reel be?',
    answer:
      `Reels published through Instagram’s API can be 3 seconds to 15 minutes long and up to ${reels.maxBytesLabel}.`,
  },
  {
    question: 'How long can a TikTok video be?',
    answer:
      'Through TikTok’s API every creator can post 3-minute videos, and some accounts can post 5 or 10 minutes. Apps like Post0 check your account’s own limit before posting.',
  },
  {
    question: 'Can I use the same video file for TikTok, Reels and Shorts?',
    answer:
      `Yes. A 1080×1920 MP4 under 3 minutes and ${reels.maxBytesLabel} passes all three. Upload the original file to each platform instead of a downloaded copy with another app’s watermark.`,
  },
];

export default function SpecsGuide() {
  return (
    <Post0Article
      path={path}
      section={{ label: 'Guides', path: '/guides' }}
      title={guide.title}
      description={description}
      answer={<p>{answerText}</p>}
      answerText={answerText}
      updatedOn={VIDEO_SPECS_CHECKED_ON}
      faq={faq}
      sources={POST0_VIDEO_SPECS.flatMap((spec) => spec.sources)}
    >
      <H2 id="one-file">One file that works everywhere</H2>
      <P>
        If you post the same clip to all three apps, use the strictest limit on
        each setting. These settings pass TikTok, Instagram Reels and YouTube
        Shorts:
      </P>
      <Table
        head={['Setting', 'Use this']}
        rows={[
          ['Resolution', POST0_SAFE_SPEC.resolution],
          ['Format', POST0_SAFE_SPEC.format],
          ['Frame rate', POST0_SAFE_SPEC.frameRate],
          ['Length', POST0_SAFE_SPEC.length],
          ['File size', POST0_SAFE_SPEC.size],
        ]}
      />

      <H2 id="comparison">Specs side by side</H2>
      <P>
        Limits for publishing through each platform’s official API, which is
        how scheduling and cross-posting apps post for you. Checked{' '}
        {VIDEO_SPECS_CHECKED_ON}.
      </P>
      <Table
        head={['', tiktok.name, reels.name, shorts.name]}
        rows={[
          ['Max length', ...POST0_VIDEO_SPECS.map((s) => s.maxSecondsNote)],
          ['Max file size', ...POST0_VIDEO_SPECS.map((s) => s.maxBytesLabel)],
          ['Aspect ratio', ...POST0_VIDEO_SPECS.map((s) => s.aspect)],
          ['Resolution', ...POST0_VIDEO_SPECS.map((s) => s.resolution)],
          ['Format', ...POST0_VIDEO_SPECS.map((s) => s.formats)],
          ['Frame rate', ...POST0_VIDEO_SPECS.map((s) => s.frameRate)],
          ['Caption', ...POST0_VIDEO_SPECS.map((s) => s.captionLimit)],
          ['Title', ...POST0_VIDEO_SPECS.map((s) => s.titleLimit)],
          ['Cover', ...POST0_VIDEO_SPECS.map((s) => s.cover)],
        ]}
      />

      <H2 id="differences">The differences that trip people up</H2>
      <UL
        items={[
          <>
            <strong>Length.</strong> A 4-minute video works as a Reel but is not
            a Short, and may be too long for your TikTok account. Keep
            cross-posted clips at 3 minutes or less.
          </>,
          <>
            <strong>Shape.</strong> YouTube only treats square or vertical
            videos as Shorts. A 16:9 clip becomes a regular video.
          </>,
          <>
            <strong>Titles.</strong> YouTube needs a title of up to 100
            characters. TikTok and Instagram use the caption instead, up to
            2,200 characters.
          </>,
          <>
            <strong>TikTok settings.</strong> TikTok requires you to choose who
            can see the post and whether comments, Duets and Stitches are
            allowed, and to disclose branded content, every time you post
            through an app.
          </>,
          <>
            <strong>Watermarks.</strong> Upload your original export. A video
            downloaded from TikTok carries its watermark onto Reels and Shorts.
          </>,
        ]}
      />

      <H2 id="check">Check your video</H2>
      <P>
        Not sure your export fits? The free{' '}
        <A href="/tools/video-spec-checker">video spec checker</A> reads your
        file in the browser and tells you which platforms it passes. Then see{' '}
        <A href="/guides/post-one-video-to-tiktok-instagram-youtube">
          how to post it to all three at once
        </A>
        .
      </P>
    </Post0Article>
  );
}
