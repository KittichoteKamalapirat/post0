import type { Metadata } from 'next';
import {
  A,
  H2,
  P,
  Post0Article,
  Table,
} from '@post0/frontend/components/post0-site/post0-article';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { YouTubeThumbnailResizer } from '@post0/frontend/components/post0-site/youtube-thumbnail-resizer';
import {
  SOCIAL_TOOLS_CHECKED_ON,
  YOUTUBE_THUMBNAIL_MAX_MB,
} from '@post0/frontend/components/post0-site/post0-tools';

const path = '/tools/youtube-thumbnail-resizer';
const title = 'YouTube Thumbnail Resizer: 1280×720, 4K and Shorts (Free)';
const description =
  'Free YouTube thumbnail resizer: turn any picture into a 1280×720, 3840×2160 or Shorts thumbnail, cropped or with a blurred background. Runs in your browser.';

export const metadata: Metadata = post0PageMetadata({
  title,
  description,
  path,
});

const answerText = `YouTube video thumbnails are 16:9. YouTube now recommends 3840×2160 pixels (2160×3840 for Shorts), at least 640 pixels wide, as a JPG or PNG under ${YOUTUBE_THUMBNAIL_MAX_MB} MB when uploaded from a computer. 1280×720 still works everywhere. Drop a picture below to resize it; it never leaves your browser.`;

export default function YouTubeThumbnailResizerPage() {
  return (
    <Post0Article
      path={path}
      section={{ label: 'Free tools', path: '/tools' }}
      title={title}
      description={description}
      answer={<p>{answerText}</p>}
      answerText={answerText}
      updatedOn={SOCIAL_TOOLS_CHECKED_ON}
      faq={[
        {
          question: 'What size is a YouTube thumbnail?',
          answer:
            '16:9. YouTube recommends 3840×2160 pixels, with a minimum width of 640 pixels. 1280×720 is the long-time standard and still looks sharp on most screens.',
        },
        {
          question: 'What is the YouTube thumbnail file size limit?',
          answer: `${YOUTUBE_THUMBNAIL_MAX_MB} MB when you upload in YouTube Studio on a computer. The resizer shows the file size of each download.`,
        },
        {
          question: 'Can I set a thumbnail for a YouTube Short?',
          answer:
            'Yes. YouTube now lets you upload a Shorts thumbnail from an image on your device; it recommends 2160×3840. Pick the Shorts size above for a 9:16 picture.',
        },
        {
          question: 'Is my picture uploaded?',
          answer:
            'No. The picture is resized on your device with the browser’s canvas, and the download is made there too.',
        },
      ]}
      sources={[
        {
          label: 'YouTube Help: add video thumbnails',
          url: 'https://support.google.com/youtube/answer/72431',
        },
        {
          label: 'YouTube Data API: thumbnails.set',
          url: 'https://developers.google.com/youtube/v3/docs/thumbnails/set',
        },
      ]}
    >
      <YouTubeThumbnailResizer />

      <H2>YouTube thumbnail sizes</H2>
      <Table
        head={['Thumbnail', 'Size', 'Shape']}
        rows={[
          ['Video, recommended', '3840×2160', '16:9'],
          ['Video, standard', '1280×720', '16:9'],
          ['Video, minimum', '640 pixels wide', '16:9'],
          ['Shorts, recommended', '2160×3840', '9:16'],
        ]}
      />
      <P>
        “Crop to fill” cuts the edges to fill the frame. “Fit with blurred
        background” keeps the whole picture and fills the sides with a blurred
        copy, which works well for vertical photos on a wide thumbnail.
      </P>

      <H2>Upload it with the video</H2>
      <P>
        Post0 can set the YouTube thumbnail when it posts your video. See{' '}
        <A href="/schedule/youtube">
          how to schedule YouTube videos and Shorts
        </A>
        , and check the title with the{' '}
        <A href="/tools/youtube-title-checker">YouTube title checker</A>.
      </P>
    </Post0Article>
  );
}
