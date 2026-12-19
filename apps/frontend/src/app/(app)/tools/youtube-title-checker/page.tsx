import type { Metadata } from 'next';
import {
  A,
  H2,
  P,
  Post0Article,
  UL,
} from '@post0/frontend/components/post0-site/post0-article';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { YouTubeTitleChecker } from '@post0/frontend/components/post0-site/youtube-title-checker';
import {
  YOUTUBE_TITLE_LIMIT,
  YOUTUBE_TITLE_VIEWS,
  SOCIAL_TOOLS_CHECKED_ON,
} from '@post0/frontend/components/post0-site/post0-tools';

const path = '/tools/youtube-title-checker';
const title = 'YouTube Title Checker: Length and Character Limit (Free)';
const description =
  'Check a YouTube title against the 100-character limit and see where phones and desktop search cut it off. Free, no signup, works for videos and Shorts.';

export const metadata: Metadata = post0PageMetadata({
  title,
  description,
  path,
});

const [mobile, desktop] = YOUTUBE_TITLE_VIEWS;

const answerText = `YouTube titles can be up to ${YOUTUBE_TITLE_LIMIT} characters and cannot contain < or >. Phones often cut titles after about ${mobile.visible} characters and desktop search after about ${desktop.visible}, depending on the screen, so put the words people search for at the start. Type a title below to check it.`;

export default function YouTubeTitleCheckerPage() {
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
          question: 'What is the YouTube title character limit?',
          answer: `${YOUTUBE_TITLE_LIMIT} characters, for regular videos and Shorts alike. YouTube Studio will not save a longer title.`,
        },
        {
          question: 'How long should a YouTube title be?',
          answer: `There is no official best length. Titles under about ${mobile.visible} characters show in full on most phones, and longer ones work too if the start says what the video is about.`,
        },
        {
          question: 'Do Shorts titles work the same way?',
          answer:
            'Yes. Shorts use the same 100-character limit. In the Shorts player the title sits over the video with little room, so lead with the hook.',
        },
      ]}
    >
      <YouTubeTitleChecker />

      <H2>What makes a good YouTube title</H2>
      <UL
        items={[
          'Start with what someone would type into search.',
          `Keep the hook in the first ${mobile.visible} characters, where every screen shows it.`,
          'Match what the thumbnail and the first seconds of the video show.',
          'Skip all caps and long lists of hashtags. Add hashtags to the description instead.',
        ]}
      />

      <H2>Post the same video everywhere</H2>
      <P>
        Post0 asks for the YouTube title next to your TikTok and Instagram
        caption and checks it before posting. See{' '}
        <A href="/schedule/youtube">how to schedule YouTube Shorts</A>, or check
        the whole file with the{' '}
        <A href="/tools/video-spec-checker">video spec checker</A>.
      </P>
    </Post0Article>
  );
}
