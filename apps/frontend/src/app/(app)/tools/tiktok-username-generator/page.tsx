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
  TIKTOK_USERNAME_CHECKED_ON,
} from '@post0/frontend/components/post0-site/post0-tools';

const path = '/tools/tiktok-username-generator';
const title = 'TikTok Username Generator and Checker (Free)';
const description =
  'Free TikTok username generator: turn your name and topic into username ideas that follow TikTok’s rules, then check if one is taken. No signup.';

export const metadata: Metadata = post0PageMetadata({
  title,
  description,
  path,
});

const rules = POST0_HANDLE_RULES.tiktok;
const { min, max } = rules;

const answerText = `A TikTok username can be ${min} to ${max} characters long and use only letters, numbers, underscores and periods, but it can’t end with a period. You can change it once every 30 days. Type your name and what you post below for ideas that follow these rules, then open each one on TikTok to see if it is free.`;

export default function TikTokUsernameGeneratorPage() {
  return (
    <Post0Article
      path={path}
      section={{ label: 'Free tools', path: '/tools' }}
      title={title}
      description={description}
      answer={<p>{answerText}</p>}
      answerText={answerText}
      updatedOn={TIKTOK_USERNAME_CHECKED_ON}
      faq={[
        {
          question: 'What are the TikTok username rules?',
          answer: `${min} to ${max} characters, using only letters, numbers, underscores and periods. A username can’t end with a period, and it has to be one nobody else holds.`,
        },
        {
          question: 'How often can I change my TikTok username?',
          answer:
            'Once every 30 days. Changing it also changes your profile link, so update any links in your other bios.',
        },
        {
          question: 'How do I know if a username is taken?',
          answer:
            'Open tiktok.com/@ followed by the name. If a profile opens, it is taken. If not, try it in the app; some names are still held by suspended or deleted accounts and free up later.',
        },
        {
          question: 'What is the difference between a username and a nickname?',
          answer:
            'The username is your @handle and profile link. The nickname is the display name shown above it, which can have spaces and emoji.',
        },
      ]}
      sources={[
        {
          label: 'TikTok Help: changing your username',
          url: 'https://support.tiktok.com/en/getting-started/setting-up-your-profile/changing-your-username',
        },
      ]}
    >
      <Post0HandleGenerator
        rules={rules}
        placeholder={{ name: 'Mia Chen', topic: 'baking', check: '@mia.bakes' }}
      />

      <H2>Tips for a good TikTok username</H2>
      <UL
        items={[
          'Use the same handle on TikTok, Instagram and YouTube so people can find you everywhere.',
          'Keep it short and easy to say out loud.',
          'Skip strings of numbers and underscores. They look like spam and are hard to remember.',
          'Put your topic in the nickname rather than the username, so you can change it later without losing your link.',
        ]}
      />

      <H2>Next steps</H2>
      <P>
        Write your profile with the{' '}
        <A href="/tools/instagram-bio-generator">bio generator</A>, find a{' '}
        <A href="/tools/best-time-to-post/tiktok">
          good time to post on TikTok
        </A>
        , and <A href="/schedule/tiktok">schedule your TikTok videos</A> with
        Post0.
      </P>
    </Post0Article>
  );
}
