import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import {
  A,
  H2,
  OL,
  P,
  Post0Article,
  Table,
  UL,
} from '@gitroom/frontend/components/post0-site/post0-article';
import {
  POST0_CROSS_POSTS,
  POST0_CROSS_POST_SOURCES,
  findPost0CrossPost,
} from '@gitroom/frontend/components/post0-site/post0-cross-post';
import {
  POST0_VIDEO_SPECS,
  VIDEO_SPECS_CHECKED_ON,
  type Post0PlatformId,
} from '@gitroom/frontend/components/post0-site/post0-video-specs';
import { post0PageMetadata } from '@gitroom/frontend/components/post0-site/post0-site.schema';

type Params = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return POST0_CROSS_POSTS.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const item = findPost0CrossPost((await params).slug);
  if (!item) return {};
  return post0PageMetadata({
    title: item.title,
    description: item.description,
    path: `/cross-post/${item.slug}`,
  });
}

const spec = (id: Post0PlatformId) => POST0_VIDEO_SPECS.find((item) => item.id === id)!;

export default async function Post0CrossPostPage({ params }: Params) {
  const item = findPost0CrossPost((await params).slug);
  if (!item) notFound();

  const from = spec(item.from);
  const to = spec(item.to);
  const related = POST0_CROSS_POSTS.filter(
    (other) =>
      other.slug !== item.slug &&
      (other.from === item.from || other.to === item.to)
  );

  return (
    <Post0Article
      path={`/cross-post/${item.slug}`}
      section={{ label: 'Cross-post', path: '/cross-post' }}
      title={item.title}
      description={item.description}
      answer={<p>{item.answer}</p>}
      answerText={item.answer}
      updatedOn={item.updatedOn}
      faq={item.faq}
      sources={[
        ...POST0_CROSS_POST_SOURCES[item.from],
        ...POST0_CROSS_POST_SOURCES[item.to],
      ].filter(
        (source, index, all) =>
          all.findIndex((other) => other.url === source.url) === index
      )}
    >
      <H2>
        Step by step: {from.name} to {to.name}
      </H2>
      <OL items={item.steps} />

      <H2>What changes between {from.name} and {to.name}</H2>
      <Table
        caption={`Limits for publishing through each platform’s official API, checked ${VIDEO_SPECS_CHECKED_ON}.`}
        head={['', from.name, to.name]}
        rows={[
          ['Max length', from.maxSecondsNote, to.maxSecondsNote],
          ['Max file size', from.maxBytesLabel, to.maxBytesLabel],
          ['Aspect ratio', from.aspect, to.aspect],
          ['Caption', from.captionLimit, to.captionLimit],
          ['Title', from.titleLimit, to.titleLimit],
          ['Cover', from.cover, to.cover],
        ]}
      />

      <H2>Watch out for</H2>
      <UL items={item.watchOut} />

      <H2>Post to both at once next time</H2>
      <P>
        Moving videos one platform at a time means uploading, captioning and
        checking settings twice. Post0 takes one video and publishes it to{' '}
        {from.name}, {to.name} and your other accounts in a single batch, with
        each platform’s settings checked first. Read{' '}
        <A href="/guides/post-one-video-to-tiktok-instagram-youtube">
          how to post one video to TikTok, Instagram and YouTube
        </A>
        , check your file with the{' '}
        <A href="/tools/video-spec-checker">video spec checker</A>, or see
        related guides:{' '}
        {related.map((other, index) => (
          <span key={other.slug}>
            {index > 0 && ', '}
            <A href={`/cross-post/${other.slug}`}>
              {spec(other.from).name} to {spec(other.to).name}
            </A>
          </span>
        ))}
        .
      </P>
    </Post0Article>
  );
}
