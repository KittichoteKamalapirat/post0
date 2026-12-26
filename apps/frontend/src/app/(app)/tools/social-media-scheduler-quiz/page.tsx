import type { Metadata } from 'next';
import {
  A,
  H2,
  P,
  Post0Article,
} from '@post0/frontend/components/post0-site/post0-article';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { Post0SchedulerPicker } from '@post0/frontend/components/post0-site/post0-scheduler-picker';
import { SCHEDULER_QUIZ_CHECKED_ON } from '@post0/frontend/components/post0-site/post0-tools';
import { POST0_FREE } from '@post0/frontend/components/post0-site/post0-site.config';

const path = '/tools/social-media-scheduler-quiz';
const title = 'Which Social Media Scheduler Should I Use? (Free Quiz)';
const description =
  'Answer a few questions about what you post, how many accounts you run and what you need, and see which scheduler fits: Post0, Buffer, Hootsuite, Later, Postiz and more.';

export const metadata: Metadata = post0PageMetadata({
  title,
  description,
  path,
});

const answerText =
  'It depends on what you need most. Teams that need approvals fit Hootsuite, an Instagram grid planner fits Later, self-hosting fits Postiz and a mix of text and link posts fits Buffer. If you post the same short video to your own TikTok, Instagram and YouTube, Post0 fits. Answer the questions below to see the pick and the reasons.';

export default function SchedulerQuizPage() {
  return (
    <Post0Article
      path={path}
      section={{ label: 'Free tools', path: '/tools' }}
      title={title}
      description={description}
      answer={<p>{answerText}</p>}
      answerText={answerText}
      updatedOn={SCHEDULER_QUIZ_CHECKED_ON}
      faq={[
        {
          question: 'Is this quiz biased toward Post0?',
          answer:
            'We make Post0, so read it with that in mind. Open "See how we decide" to see every question and answer. Post0 is picked only when you post short video to fewer than 15 accounts and need none of the features it lacks.',
        },
        {
          question: 'Which scheduler is free?',
          answer: `Post0 is free for ${POST0_FREE.videosPerMonth} videos a month on unlimited channels. Buffer and Publer have free plans with 3 channels. Postiz is free if you host it yourself.`,
        },
      ]}
    >
      <Post0SchedulerPicker />

      <H2>How the prices compare</H2>
      <P>
        See every tool’s cheapest plan side by side on the{' '}
        <A href="/compare">compare page</A>, with a full comparison for each.
      </P>
    </Post0Article>
  );
}
