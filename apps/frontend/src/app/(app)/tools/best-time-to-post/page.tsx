import type { Metadata } from 'next';
import {
  A,
  H2,
  OL,
  P,
  Post0Article,
  Table,
} from '@gitroom/frontend/components/post0-site/post0-article';
import { post0PageMetadata } from '@gitroom/frontend/components/post0-site/post0-site.schema';
import { BestTimeToPost } from '@gitroom/frontend/components/post0-site/best-time-to-post';
import {
  POST0_POSTING_WINDOWS,
  POST0_TOOLS,
  type Post0PostingWindow,
} from '@gitroom/frontend/components/post0-site/post0-tools';

const path = '/tools/best-time-to-post';
const title = 'Best Time to Post on TikTok, Instagram and YouTube Today';
const description =
  'Free tool: see good times to post today in your own time zone, then find your real best time in TikTok, Instagram and YouTube analytics. No signup.';

export const metadata: Metadata = post0PageMetadata({
  title,
  description,
  path,
});

const updatedOn =
  POST0_TOOLS.find((tool) => tool.slug === 'best-time-to-post')?.updatedOn ||
  '';

const hour = (value: number) =>
  value === 12 ? '12 pm' : value > 12 ? `${value - 12} pm` : `${value} am`;
const windows = (list: Post0PostingWindow[]) =>
  list
    .map((window) => `${hour(window.startHour)}–${hour(window.endHour)}`)
    .join(', ');

const answerText = `There is no single best time: it is when your own followers are online. As a starting point, post on weekdays at ${windows(
  POST0_POSTING_WINDOWS.weekday
)} and on weekends at ${windows(
  POST0_POSTING_WINDOWS.weekend
)}, in your followers’ time zone. Then switch to the times your analytics show; TikTok, Instagram and YouTube all have a report for it.`;

export default function BestTimeToPostPage() {
  return (
    <Post0Article
      path={path}
      section={{ label: 'Free tools', path: '/tools' }}
      title={title}
      description={description}
      answer={<p>{answerText}</p>}
      answerText={answerText}
      updatedOn={updatedOn}
      faq={[
        {
          question: 'What is the best time to post on TikTok today?',
          answer: `Start with the next window in the tool above, in your followers’ time zone. On a weekday that is ${windows(
            POST0_POSTING_WINDOWS.weekday
          )}; on weekends ${windows(
            POST0_POSTING_WINDOWS.weekend
          )}. Your TikTok analytics will show the hours your own followers are most active.`,
        },
        {
          question: 'What is the best time to post on Instagram?',
          answer:
            'When your followers are most active. Open Insights, tap Total followers and scroll to Most active times. Post 30 to 60 minutes before the busiest hour.',
        },
        {
          question: 'Where do these times come from?',
          answer:
            'TikTok, Instagram and YouTube do not publish best posting times, so these are a rule of thumb based on when people usually check their phones: before work, at lunch and in the evening. Treat them as a first test, not data about your audience.',
        },
        {
          question: 'Does posting time really matter?',
          answer:
            'A little. Short videos keep being recommended for days, so the video itself matters far more. Posting before your followers are online gives it a better first hour.',
        },
      ]}
      sources={[
        {
          label: 'YouTube Help: schedule your video’s publish time',
          url: 'https://support.google.com/youtube/answer/1270709',
        },
        {
          label: 'Instagram Help: schedule posts and Reels',
          url: 'https://help.instagram.com/iphone-app/439971288310029',
        },
      ]}
    >
      <BestTimeToPost />

      <H2>Find your real best time in each app</H2>
      <Table
        head={['App', 'Where to look', 'What it shows']}
        rows={[
          [
            'TikTok',
            'TikTok Studio, then Analytics, then Followers',
            'The hours and days your followers are most active',
          ],
          [
            'Instagram',
            'Insights, then Total followers, then Most active times',
            'Busiest hours and days for your followers (professional account needed)',
          ],
          [
            'YouTube',
            'YouTube Studio, then Analytics, then Audience',
            '“When your viewers are on YouTube”, a grid of days and hours',
          ],
        ]}
      />
      <P>
        These reports need some history, so a new account may not see them yet.
        Until then, use the times above.
      </P>

      <H2>Turn it into a posting schedule</H2>
      <OL
        items={[
          'Pick two or three slots a week that sit just before your followers’ busiest hours.',
          'Schedule posts for those slots so you don’t have to be online at that moment.',
          'After three or four weeks, compare views in the first 48 hours for each slot and keep the best ones.',
        ]}
      />

      <H2>Posting the same video to every platform</H2>
      <P>
        Followers peak at different times on each app. It is fine to post
        everywhere at once, but if your analytics differ, schedule each platform
        at its own best time with the same video. See{' '}
        <A href="/guides/post-one-video-to-tiktok-instagram-youtube">
          how to post one video to TikTok, Instagram and YouTube
        </A>
        , and write the caption with the{' '}
        <A href="/tools/caption-hashtag-generator">
          caption and hashtag generator
        </A>
        .
      </P>
    </Post0Article>
  );
}
