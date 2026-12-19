import type { Metadata } from 'next';
import {
  A,
  H2,
  OL,
  P,
  Post0Article,
} from '@post0/frontend/components/post0-site/post0-article';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { InstagramGridMaker } from '@post0/frontend/components/post0-site/instagram-image-splitter';
import { SOCIAL_TOOLS_CHECKED_ON } from '@post0/frontend/components/post0-site/post0-tools';

const path = '/tools/instagram-grid-maker';
const title = 'Instagram Grid Maker: Split a Picture into a 3×3 Grid (Free)';
const description =
  'Split one picture into 3, 6, 9 or 12 Instagram posts that line up on the new 3:4 profile grid. Free, no signup, and your picture never leaves your browser.';

export const metadata: Metadata = post0PageMetadata({
  title,
  description,
  path,
});

const answerText =
  'Drop a picture, pick how many rows you want, and download the tiles. Each tile is a 1080×1350 post. The tiles overlap a little so the picture lines up on the 3:4 profile grid Instagram uses now. Post them starting with #1 (the bottom right tile) and end with the top left one.';

export default function InstagramGridMakerPage() {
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
          question: 'What size is the Instagram grid now?',
          answer:
            'Since January 2025 the profile grid shows every post as a 3:4 rectangle instead of a square. A 1080×1350 (4:5) post loses a thin strip on the left and right in the grid, and shows in full when opened.',
        },
        {
          question: 'In which order do I post a grid?',
          answer:
            'The newest post appears top left, so post the bottom right tile first and the top left tile last. The files are numbered in that order.',
        },
        {
          question: 'Will old square grid templates still line up?',
          answer:
            'No. Square tiles get cropped on the 3:4 grid and the seams stop matching. Make the grid again with this tool.',
        },
        {
          question: 'Is my picture uploaded?',
          answer:
            'No. The tiles are made in your browser. Nothing is sent to Post0.',
        },
      ]}
    >
      <InstagramGridMaker />

      <H2>How to post an Instagram grid</H2>
      <OL
        items={[
          'Pick a tall or square picture, ideally about 3,100 px wide, so the tiles stay sharp. A wide picture gets its sides cut.',
          'Choose 3, 6, 9 or 12 posts. More rows means a taller picture is used.',
          'Download all tiles. They are numbered in posting order.',
          'Post #1 first, then #2 and so on, with nothing else in between. Choose 4:5 (portrait) in the Instagram crop screen so nothing is cut.',
        ]}
      />

      <H2>Make it less work</H2>
      <P>
        A 9-post grid is nine posts to upload. With Post0 you can{' '}
        <A href="/schedule/instagram">schedule Instagram posts</A> from the web
        or your iPhone, so each tile can go out on its own day. For one wide
        picture inside a single post, use the{' '}
        <A href="/tools/instagram-carousel-splitter">carousel splitter</A>{' '}
        instead.
      </P>
    </Post0Article>
  );
}
