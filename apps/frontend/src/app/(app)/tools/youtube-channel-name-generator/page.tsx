import type { Metadata } from 'next';
import {
  A,
  H2,
  P,
  Post0Article,
  UL,
} from '@post0/frontend/components/post0-site/post0-article';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { Post0HandleGenerator } from '@post0/frontend/components/post0-site/post0-handle-generator';
import {
  POST0_HANDLE_RULES,
  YOUTUBE_HANDLE_CHECKED_ON,
} from '@post0/frontend/components/post0-site/post0-tools';

const path = '/tools/youtube-channel-name-generator';
const title = 'YouTube Channel Name Generator and Handle Checker (Free)';
const description =
  'Free YouTube channel name generator: turn your name and topic into channel names and @handles that follow YouTube’s rules, then check if a handle is taken.';

export const metadata: Metadata = post0PageMetadata({
  title,
  description,
  path,
});

const rules = POST0_HANDLE_RULES.youtube;

const answerText = `A YouTube channel has a name, shown on your channel and videos, and an @handle, which is your channel link. Handles in Latin letters are ${rules.min} to ${rules.max} characters and can use letters, numbers, ${rules.separatorsText}, but not at the start or end. Type your name and topic below for name and handle ideas, then open each handle on YouTube to see if it is free.`;

export default function YouTubeChannelNameGeneratorPage() {
  return (
    <Post0Article
      path={path}
      section={{ label: 'Free tools', path: '/tools' }}
      title={title}
      description={description}
      answer={<p>{answerText}</p>}
      answerText={answerText}
      updatedOn={YOUTUBE_HANDLE_CHECKED_ON}
      faq={[
        {
          question:
            'What is the difference between a channel name and a handle?',
          answer:
            'The channel name is the title people see on your channel and under your videos; it can have spaces and capitals. The handle starts with @, is unique to you and makes up your channel link, youtube.com/@handle.',
        },
        {
          question: 'What are the YouTube handle rules?',
          answer: `In Latin letters, ${rules.min} to ${rules.max} characters using letters, numbers, ${rules.separatorsText}. Separators can’t be the first or last character, and handles aren’t case-sensitive. Handles in other scripts, such as Japanese or Korean, have different lengths.`,
        },
        {
          question: 'How do I know if a handle is taken?',
          answer:
            'Open youtube.com/@ followed by the handle. If a channel opens, it is taken. YouTube Studio also tells you when you type it under Customization, then Basic info.',
        },
        {
          question: 'Should my YouTube name match my TikTok and Instagram?',
          answer:
            'If you can, yes. The same handle everywhere makes you easy to find. Try the TikTok username generator with the same words.',
        },
      ]}
      sources={[
        {
          label: 'YouTube Help: handle guidelines',
          url: 'https://support.google.com/youtube/answer/11585688',
        },
      ]}
    >
      <Post0HandleGenerator
        rules={rules}
        channelNames
        placeholder={{
          name: 'Mia Chen',
          topic: 'home baking',
          check: '@miabakes',
        }}
      />

      <H2>Tips for a good YouTube channel name</H2>
      <UL
        items={[
          'Say what the channel is about, or use your own name if you are the show.',
          'Keep it short enough to read on a phone under each video.',
          'Check that the handle is free on TikTok and Instagram too, before you settle.',
          'Avoid names that copy a brand or another creator. YouTube can reclaim handles that impersonate someone.',
        ]}
      />

      <H2>Next steps</H2>
      <P>
        Check your first title with the{' '}
        <A href="/tools/youtube-title-checker">YouTube title checker</A>, make a
        thumbnail with the{' '}
        <A href="/tools/youtube-thumbnail-resizer">thumbnail resizer</A>, and{' '}
        <A href="/schedule/youtube">schedule your YouTube videos and Shorts</A>{' '}
        with Post0. Need a TikTok handle too? Try the{' '}
        <A href="/tools/tiktok-username-generator">TikTok username generator</A>
        .
      </P>
    </Post0Article>
  );
}
