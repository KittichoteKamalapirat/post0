import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import {
  A,
  H2,
  OL,
  P,
  Post0Article,
  UL,
} from '@post0/frontend/components/post0-site/post0-article';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { BestTimeToPost } from '@post0/frontend/components/post0-site/best-time-to-post';
import {
  POST0_BEST_TIME_PLATFORMS,
  POST0_POSTING_WINDOWS,
  BEST_TIME_PLATFORMS_CHECKED_ON,
  findPost0BestTimePlatform,
  post0PostingWindowsText,
} from '@post0/frontend/components/post0-site/post0-tools';
import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';

type Params = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return POST0_BEST_TIME_PLATFORMS.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const item = findPost0BestTimePlatform((await params).slug);
  if (!item) return {};
  return post0PageMetadata({
    title: item.title,
    description: item.description,
    path: `/tools/best-time-to-post/${item.slug}`,
  });
}

export default async function Post0BestTimePlatformPage({ params }: Params) {
  const item = findPost0BestTimePlatform((await params).slug);
  if (!item) notFound();

  const answerText = `There is no single best time to post on ${
    item.name
  }: it is when your own followers are online. As a starting point, post on weekdays at ${post0PostingWindowsText(
    POST0_POSTING_WINDOWS.weekday
  )} and on weekends at ${post0PostingWindowsText(
    POST0_POSTING_WINDOWS.weekend
  )}, in your followers’ time zone. Then switch to the hours ${
    item.name
  } shows in your analytics.`;
  const others = POST0_BEST_TIME_PLATFORMS.filter(
    (other) => other.slug !== item.slug
  );

  return (
    <Post0Article
      path={`/tools/best-time-to-post/${item.slug}`}
      section={{ label: 'Best time to post', path: '/tools/best-time-to-post' }}
      title={item.title}
      description={item.description}
      answer={
        <div className="flex items-start gap-4">
          <PlatformIcon identifier={item.identifier} size={36} />
          <p>{answerText}</p>
        </div>
      }
      answerText={answerText}
      updatedOn={BEST_TIME_PLATFORMS_CHECKED_ON}
      faq={item.faq}
      sources={item.sources}
    >
      <BestTimeToPost />

      <H2>Find your followers’ best time in {item.name}</H2>
      <OL items={item.where} />
      <P>{item.whereNote}</P>

      <H2>Tips for posting on {item.name}</H2>
      <UL items={item.tips} />

      <H2>Other apps</H2>
      <P>
        Followers peak at different times on each app. See the best time to post
        on{' '}
        {others.map((other, index) => (
          <span key={other.slug}>
            {index > 0 && (index === others.length - 1 ? ' and ' : ', ')}
            <A href={`/tools/best-time-to-post/${other.slug}`}>{other.name}</A>
          </span>
        ))}
        , or{' '}
        <A href="/guides/post-one-video-to-tiktok-instagram-youtube">
          post one video to TikTok, Instagram and YouTube
        </A>{' '}
        with each app at its own time.
      </P>
    </Post0Article>
  );
}
