import type { Metadata } from 'next';
import {
  A,
  H2,
  P,
  Post0Article,
  UL,
} from '@gitroom/frontend/components/post0-site/post0-article';
import { post0PageMetadata } from '@gitroom/frontend/components/post0-site/post0-site.schema';
import { VideoSpecChecker } from '@gitroom/frontend/components/post0-site/video-spec-checker';
import {
  POST0_VIDEO_SPECS,
  VIDEO_SPECS_CHECKED_ON,
} from '@gitroom/frontend/components/post0-site/post0-video-specs';

const path = '/tools/video-spec-checker';
const title = 'Free Video Spec Checker for TikTok, Reels and Shorts';
const description =
  'Check if your video meets TikTok, Instagram Reels and YouTube Shorts limits for length, size and shape. Free, no signup, and your video never leaves your browser.';

export const metadata: Metadata = post0PageMetadata({ title, description, path });

const answerText =
  'Drop a video below to see whether it meets TikTok, Instagram Reels and YouTube Shorts limits for length, file size, shape and format. It runs in your browser, so the video is never uploaded.';

export default function VideoSpecCheckerPage() {
  return (
    <Post0Article
      path={path}
      section={{ label: 'Free tools', path: '/tools/video-spec-checker' }}
      title={title}
      description={description}
      answer={<p>{answerText}</p>}
      answerText={answerText}
      updatedOn={VIDEO_SPECS_CHECKED_ON}
      faq={[
        {
          question: 'Is my video uploaded anywhere?',
          answer:
            'No. The checker reads the file’s length, size and dimensions in your browser. Nothing is sent to Post0 or anyone else.',
        },
        {
          question: 'Why can’t it check frame rate or codec?',
          answer:
            'Browsers do not expose a video’s frame rate or codec reliably. Exporting at 30 fps with H.264 video and AAC audio works on all three platforms.',
        },
      ]}
      sources={POST0_VIDEO_SPECS.flatMap((spec) => spec.sources)}
    >
      <VideoSpecChecker />

      <H2>What it checks</H2>
      <UL
        items={[
          'Length against each platform’s maximum (and Instagram’s 3-second minimum).',
          'File size against each platform’s upload limit.',
          'Shape: YouTube only counts square or vertical videos as Shorts.',
          'File format against what TikTok and Instagram accept.',
        ]}
      />
      <P>
        The limits come from each platform’s official API documentation. See
        them side by side in{' '}
        <A href="/guides/tiktok-reels-shorts-video-specs">
          TikTok vs Reels vs Shorts specs
        </A>
        , or learn{' '}
        <A href="/guides/post-one-video-to-tiktok-instagram-youtube">
          how to post one video to all three at once
        </A>
        .
      </P>
    </Post0Article>
  );
}
