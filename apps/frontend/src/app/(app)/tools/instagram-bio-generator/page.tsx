import type { Metadata } from 'next';
import {
  A,
  H2,
  P,
  Post0Article,
  UL,
} from '@post0/frontend/components/post0-site/post0-article';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { InstagramBioGenerator } from '@post0/frontend/components/post0-site/instagram-bio-generator';
import {
  INSTAGRAM_BIO_LIMIT,
  SOCIAL_TOOLS_CHECKED_ON,
} from '@post0/frontend/components/post0-site/post0-tools';

const path = '/tools/instagram-bio-generator';
const title = 'Instagram Bio Generator: Free Bio Ideas Under 150 Characters';
const description =
  'Free Instagram bio generator: say who you are and what you post, and get five bio ideas checked against the 150-character limit. No signup, no AI account.';

export const metadata: Metadata = post0PageMetadata({
  title,
  description,
  path,
});

const answerText = `A good Instagram bio says who you are, what people get from following you and what to do next, in ${INSTAGRAM_BIO_LIMIT} characters or less. Fill in the boxes below and the tool arranges your words into five bios you can copy. It runs in your browser, so nothing you type is sent anywhere.`;

export default function InstagramBioGeneratorPage() {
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
          question: 'How long can an Instagram bio be?',
          answer: `${INSTAGRAM_BIO_LIMIT} characters. Spaces, line breaks and emoji all count, and Instagram stops you typing past the limit.`,
        },
        {
          question: 'Does this tool use AI?',
          answer:
            'No. It puts your own words into a few common bio shapes. That keeps it fast and free, and the bio still sounds like you. Edit the result before you paste it.',
        },
        {
          question: 'How do I add line breaks to my Instagram bio?',
          answer:
            'Copy a bio from this page and paste it into Edit profile, then Bio. The line breaks usually come with it. If they do not, type them in the app.',
        },
        {
          question: 'Should I put a link in my bio?',
          answer:
            'Use the separate Links field in Edit profile; links typed into the bio are not clickable. Say in the bio what the link is for, like “Free meal plan below”.',
        },
      ]}
    >
      <InstagramBioGenerator />

      <H2>What makes a good Instagram bio</H2>
      <UL
        items={[
          'Say who you are in a few words, the way a new visitor would describe you.',
          'Promise what they get from following: recipes, tips, laughs, behind the scenes.',
          'Add one thing that makes you credible, if you have it.',
          'End with one action that points to your link.',
          'Use your name field for the words people search, like “Sam | Easy Dinners”. Instagram search reads it.',
        ]}
      />

      <H2>Next: fill your grid</H2>
      <P>
        Once the bio is set, plan the first posts with the{' '}
        <A href="/tools/instagram-grid-maker">Instagram grid maker</A>, write
        captions with the{' '}
        <A href="/tools/caption-hashtag-generator">
          caption and hashtag generator
        </A>
        , and <A href="/schedule/instagram">schedule your Reels</A> with Post0.
      </P>
    </Post0Article>
  );
}
