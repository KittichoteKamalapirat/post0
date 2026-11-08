import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import {
  A,
  H2,
  P,
  Post0Article,
  Table,
  UL,
} from '@gitroom/frontend/components/post0-site/post0-article';
import {
  POST0_COMPARISONS,
  findPost0Comparison,
} from '@gitroom/frontend/components/post0-site/post0-comparisons';
import { post0PageMetadata } from '@gitroom/frontend/components/post0-site/post0-site.schema';

type Params = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return POST0_COMPARISONS.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const item = findPost0Comparison((await params).slug);
  if (!item) return {};
  return post0PageMetadata({
    title: item.title,
    description: item.description,
    path: `/compare/${item.slug}`,
  });
}

export default async function Post0ComparisonPage({ params }: Params) {
  const item = findPost0Comparison((await params).slug);
  if (!item) notFound();

  return (
    <Post0Article
      path={`/compare/${item.slug}`}
      section={{ label: 'Compare', path: '/compare' }}
      title={`Post0 vs ${item.name}`}
      description={item.description}
      answer={<p>{item.answer}</p>}
      answerText={item.answer}
      updatedOn={item.checkedOn}
      faq={item.faq}
      sources={[
        { label: `${item.name} pricing`, url: item.pricingUrl },
        { label: 'Post0 pricing', url: 'https://post0.ai/pricing' },
      ]}
    >
      <H2>At a glance</H2>
      <Table
        caption={`Prices in USD from each company’s pricing page, checked ${item.checkedOn}.`}
        head={['', 'Post0', item.name]}
        rows={item.rows.map((row) => [row.label, row.post0, row.them])}
      />

      <H2>When {item.name} is the better choice</H2>
      <UL items={item.theyAreBetterFor} />

      <H2>When Post0 is the better choice</H2>
      <UL items={item.post0IsBetterFor} />

      <H2>The bottom line</H2>
      <P>
        Both tools post to TikTok, Instagram and YouTube. The difference is who
        they are built for. Post0 is for one creator who wants to send the same
        short video to their own accounts with each platform’s settings
        checked. If that is you, start with your free first batch. If not,{' '}
        {item.name} may fit better. See all{' '}
        <A href="/compare">comparisons</A> or read{' '}
        <A href="/guides/post-one-video-to-tiktok-instagram-youtube">
          how to post one video to TikTok, Instagram and YouTube at once
        </A>
        .
      </P>
    </Post0Article>
  );
}
