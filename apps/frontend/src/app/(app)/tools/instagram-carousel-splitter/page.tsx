import type { Metadata } from 'next';
import {
  A,
  H2,
  OL,
  P,
  Post0Article,
} from '@post0/frontend/components/post0-site/post0-article';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { InstagramCarouselSplitter } from '@post0/frontend/components/post0-site/instagram-image-splitter';
import { SOCIAL_TOOLS_CHECKED_ON } from '@post0/frontend/components/post0-site/post0-tools';

const path = '/tools/instagram-carousel-splitter';
const title = 'Instagram Carousel Splitter: Seamless Panorama Slides (Free)';
const description =
  'Cut a wide picture into 2 to 10 slides for a seamless Instagram carousel, in 4:5, 1:1 or 3:4. Free, no signup, and your picture never leaves your browser.';

export const metadata: Metadata = post0PageMetadata({
  title,
  description,
  path,
});

const answerText =
  'Drop a wide picture, pick the number of slides and the shape, and download the slides. Each slide is 1080 px wide, cut edge to edge, so the picture continues as people swipe. Portrait 4:5 (1080×1350) takes the most room in the feed.';

export default function InstagramCarouselSplitterPage() {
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
          question: 'What size should Instagram carousel slides be?',
          answer:
            'Use 1080×1350 (4:5) for the most room in the feed, or 1080×1080 for squares. Every slide in one carousel takes the shape of the first, so keep them all the same.',
        },
        {
          question: 'How many slides can a carousel have?',
          answer:
            'Instagram allows up to 20 photos and videos in one carousel. This tool makes up to 10, which is plenty for a panorama.',
        },
        {
          question: 'Why does my panorama not line up?',
          answer:
            'Usually because Instagram cropped the slides. In the crop screen, pick the same shape as your slides (4:5 or 1:1) before adding them.',
        },
        {
          question: 'Is my picture uploaded?',
          answer:
            'No. The slides are made in your browser. Nothing is sent to Post0.',
        },
      ]}
    >
      <InstagramCarouselSplitter />

      <H2>How to post a seamless carousel</H2>
      <OL
        items={[
          'Start with a picture about as wide as the slides together: 3 slides in 4:5 need about 3240×1350 px.',
          'Pick the number of slides and the shape, then download all.',
          'In Instagram, start a post, tap “Select multiple” and pick the slides in order, 1 first.',
          'Set the crop to the same shape as your slides, then post.',
        ]}
      />

      <H2>Schedule it with the rest of your posts</H2>
      <P>
        Post0 can post photo carousels to Instagram and TikTok, from the web,
        your iPhone or an AI assistant. See{' '}
        <A href="/schedule/instagram">how to schedule Instagram posts</A>. For a
        picture that spreads across your profile, use the{' '}
        <A href="/tools/instagram-grid-maker">Instagram grid maker</A>.
      </P>
    </Post0Article>
  );
}
