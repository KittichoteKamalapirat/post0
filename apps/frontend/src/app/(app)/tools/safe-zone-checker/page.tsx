import type { Metadata } from 'next';
import {
  A,
  H2,
  OL,
  P,
  Post0Article,
} from '@gitroom/frontend/components/post0-site/post0-article';
import { post0PageMetadata } from '@gitroom/frontend/components/post0-site/post0-site.schema';
import { SafeZoneChecker } from '@gitroom/frontend/components/post0-site/safe-zone-checker';
import {
  POST0_SHARED_SAFE_ZONE,
  SAFE_ZONES_CHECKED_ON,
} from '@gitroom/frontend/components/post0-site/post0-video-specs';

const path = '/tools/safe-zone-checker';
const title = 'TikTok, Reels and Shorts Safe Zone Checker and Template';
const description =
  'See where captions and buttons cover your video on TikTok, Instagram Reels and YouTube Shorts. Free safe zone overlay PNG, no signup, nothing uploaded.';

export const metadata: Metadata = post0PageMetadata({
  title,
  description,
  path,
});

const { top, bottom, left, right } = POST0_SHARED_SAFE_ZONE;

const answerText = `On a 1080×1920 vertical video, keep text and faces at least ${top} px from the top, ${bottom} px from the bottom, ${left} px from the left and ${right} px from the right. That box clears the captions, usernames and buttons on TikTok, Instagram Reels and YouTube Shorts. Drop a frame below to check it, or download the overlay template.`;

export default function SafeZoneCheckerPage() {
  return (
    <Post0Article
      path={path}
      section={{ label: 'Free tools', path: '/tools' }}
      title={title}
      description={description}
      answer={<p>{answerText}</p>}
      answerText={answerText}
      updatedOn={SAFE_ZONES_CHECKED_ON}
      faq={[
        {
          question: 'What is the TikTok safe zone?',
          answer:
            'The middle of the frame that TikTok’s caption, username, sound label and side buttons do not cover. On 1080×1920, keep about 450 px clear at the bottom and 140 px on the right.',
        },
        {
          question: 'What is the Instagram Reels safe zone?',
          answer:
            'Reels cover the bottom with the username, caption and audio, and the right edge with like, comment and share. On 1080×1920, keep about 420 px clear at the bottom, 220 px at the top and 120 px on the right.',
        },
        {
          question: 'Are these official numbers?',
          answer:
            'No. TikTok, Instagram and YouTube do not publish safe zone sizes for regular posts, and the covered area changes with the phone, the caption length and app updates. These are rules of thumb with some margin.',
        },
        {
          question: 'Is my video uploaded?',
          answer:
            'No. The preview and the overlay template are made in your browser. Nothing is sent to Post0.',
        },
      ]}
    >
      <SafeZoneChecker />

      <H2>How to use the safe zone template</H2>
      <OL
        items={[
          'Pick a platform above, or “All three” if you post the same video everywhere.',
          'Download the overlay and put it on the top layer of a 1080×1920 project in your editor.',
          'Keep on-screen text, subtitles, faces and products inside the dashed box. Backgrounds can fill the whole frame.',
          'Hide or delete the overlay layer before you export.',
        ]}
      />

      <H2>Where to put subtitles</H2>
      <P>
        Burned-in subtitles are what most often gets covered. Place them just
        above the bottom line of the box, around {1920 - bottom - 70}–
        {1920 - bottom} px from the top, instead of at the very bottom of the
        frame. Keep captions short, too: a long caption that viewers expand
        covers even more of the video.
      </P>

      <H2>Check before you post</H2>
      <P>
        Apps change their layouts, so save the video as a draft in each app and
        watch it full screen once. To check length, size and shape as well, use
        the <A href="/tools/video-spec-checker">video spec checker</A>, and see{' '}
        <A href="/guides/tiktok-reels-shorts-video-specs">
          TikTok vs Reels vs Shorts specs
        </A>{' '}
        for every limit side by side.
      </P>
    </Post0Article>
  );
}
