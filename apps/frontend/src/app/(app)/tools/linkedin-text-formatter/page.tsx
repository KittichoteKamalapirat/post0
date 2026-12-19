import type { Metadata } from 'next';
import {
  A,
  H2,
  P,
  Post0Article,
  UL,
} from '@post0/frontend/components/post0-site/post0-article';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { LinkedInTextFormatter } from '@post0/frontend/components/post0-site/linkedin-text-formatter';
import {
  LINKEDIN_FOLD,
  LINKEDIN_POST_LIMIT,
  SOCIAL_TOOLS_CHECKED_ON,
} from '@post0/frontend/components/post0-site/post0-tools';

const path = '/tools/linkedin-text-formatter';
const title = 'LinkedIn Text Formatter: Bold, Italic and Bullets (Free)';
const description =
  'Make bold and italic text and bullet points for LinkedIn posts, count characters against the 3,000 limit, and preview the “see more” cut. Free, no signup.';

export const metadata: Metadata = post0PageMetadata({
  title,
  description,
  path,
});

const answerText = `LinkedIn has no bold or italic button, so select text below and press Bold or Italic: it swaps the letters for Unicode letters that look bold or italic and paste anywhere. Then copy the post into LinkedIn. Posts can be ${LINKEDIN_POST_LIMIT.toLocaleString(
  'en-US'
)} characters, but only about the first ${
  LINKEDIN_FOLD.desktop
} show before “see more”.`;

export default function LinkedInTextFormatterPage() {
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
          question: 'How do you bold text on LinkedIn?',
          answer:
            'LinkedIn posts do not support formatting, so bold text is made of Unicode characters that look bold. Write the post here, select the words, press Bold, and copy it into LinkedIn.',
        },
        {
          question: 'Is bold text bad for accessibility?',
          answer:
            'It can be. Some screen readers read styled Unicode letters one by one or skip them, and LinkedIn search may not match them. Use bold for a few words, not whole paragraphs.',
        },
        {
          question: 'How many characters show before “see more”?',
          answer: `About ${LINKEDIN_FOLD.desktop} on a computer and ${LINKEDIN_FOLD.mobile} on a phone, and fewer if the opening lines are short. LinkedIn does not publish the number and it changes with the screen.`,
        },
        {
          question: 'What is the LinkedIn post character limit?',
          answer: `${LINKEDIN_POST_LIMIT.toLocaleString(
            'en-US'
          )} characters for a post. This tool counts styled letters and most emoji as two characters, so leave some room.`,
        },
      ]}
    >
      <LinkedInTextFormatter />

      <H2>Tips for a LinkedIn post people open</H2>
      <UL
        items={[
          'Say the point in the first line. Everything after the fold is only read by people who tap “see more”.',
          'Bold one phrase per post at most, so it still stands out.',
          'Use short lines and blank lines between ideas. Bullets help lists read on a phone.',
          'Finish with a question to get comments.',
        ]}
      />

      <H2>Schedule it instead of posting live</H2>
      <P>
        Post0 can <A href="/schedule/linkedin">schedule LinkedIn posts</A> to
        your profile from the web or your iPhone, next to the same post for X,
        Threads and Facebook. See{' '}
        <A href="/blog/how-to-schedule-linkedin-posts">
          how to schedule LinkedIn posts
        </A>{' '}
        for the steps.
      </P>
    </Post0Article>
  );
}
