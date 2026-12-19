import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import {
  A,
  H2,
  P,
  Post0Article,
  Table,
  UL,
} from '@post0/frontend/components/post0-site/post0-article';
import {
  POST0_PLATFORM_PAGES,
  findPost0PlatformPage,
} from '@post0/frontend/components/post0-site/post0-platforms';
import {
  POST0_FREE,
  POST0_PRO_PLANS,
  POST0_SITE,
} from '@post0/frontend/components/post0-site/post0-site.config';
import { findLivePost0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';

type Params = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

// Related blog posts appear once they go live, like the sitemap.
export const revalidate = 3600;

export function generateStaticParams() {
  return POST0_PLATFORM_PAGES.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const item = findPost0PlatformPage((await params).slug);
  if (!item) return {};
  return post0PageMetadata({
    title: item.title,
    description: item.description,
    path: `/schedule/${item.slug}`,
  });
}

// A link to a scheduled blog post would 404 until it publishes.
const isLive = (href: string) =>
  !href.startsWith('/blog/') || !!findLivePost0BlogPost(href.slice('/blog/'.length));

export default async function Post0PlatformSchedulePage({ params }: Params) {
  const item = findPost0PlatformPage((await params).slug);
  if (!item) notFound();

  const related = item.related.filter((link) => isLive(link.href));
  const others = POST0_PLATFORM_PAGES.filter((other) => other.slug !== item.slug);

  return (
    <Post0Article
      path={`/schedule/${item.slug}`}
      section={{ label: 'Schedule', path: '/schedule' }}
      title={item.title}
      description={item.description}
      answer={<p>{item.answer}</p>}
      answerText={item.answer}
      updatedOn={item.updatedOn}
      faq={item.faq}
      sources={item.sources}
      cta={{
        title: `Schedule your next ${item.name} post`,
        body: `Connect ${item.name} with its official sign-in and schedule your first post in a minute. ${POST0_SITE.name} is free for ${POST0_FREE.videosPerMonth} videos a month, with as many channels as you like.`,
      }}
    >
      <H2>What you can post to {item.name}</H2>
      <UL items={item.canPost} />

      <H2>How it works</H2>
      <UL
        items={[
          `Connect your ${item.name} account with ${item.name}’s own sign-in.`,
          'Upload your video or photos, or write the text.',
          `Pick ${item.name} and any other channels, and adjust the text and settings for each.`,
          'Publish now or pick a date and time. Post0 shows the result for each channel, with a retry if one fails.',
        ]}
      />

      <H2>Before you connect</H2>
      <UL items={item.before} />

      <H2>{item.name}’s own scheduler or Post0?</H2>
      <Table
        caption={`Checked ${item.updatedOn}. Prices in USD.`}
        head={['', `${item.name} built-in`, POST0_SITE.name]}
        rows={[
          ...item.rows.map((row) => [row.label, row.native, row.post0]),
          [
            'Price',
            'Free',
            `Free for ${POST0_FREE.videosPerMonth} videos a month, then ${POST0_PRO_PLANS[0].price} a month or ${POST0_PRO_PLANS[1].price} a year`,
          ],
        ]}
      />

      <H2>Who it is for</H2>
      <UL items={item.goodFor} />

      <H2>Who should use something else</H2>
      <UL items={item.notFor} />

      {related.length > 0 && (
        <>
          <H2>Learn more</H2>
          <UL
            items={related.map((link) => (
              <A key={link.href} href={link.href}>
                {link.label}
              </A>
            ))}
          />
        </>
      )}

      <H2>Other platforms</H2>
      <P>
        {others.map((other, index) => (
          <span key={other.slug}>
            {index > 0 && ' · '}
            <A href={`/schedule/${other.slug}`}>{other.name}</A>
          </span>
        ))}
      </P>
    </Post0Article>
  );
}
