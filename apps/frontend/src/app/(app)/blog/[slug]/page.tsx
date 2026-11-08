import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Post0Article } from '@gitroom/frontend/components/post0-site/post0-article';
import {
  findLivePost0BlogPost,
  post0BlogImagePath,
  post0BlogPublishedOn,
  post0BlogUpdatedOn,
} from '@gitroom/frontend/components/post0-site/blog/post0-blog';
import { Post0Markdown } from '@gitroom/frontend/components/post0-site/blog/post0-markdown';
import { post0PageMetadata } from '@gitroom/frontend/components/post0-site/post0-site.schema';

// Rendered per request so scheduled posts appear once their time passes.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = findLivePost0BlogPost((await params).slug);
  if (!post) return {};
  return post0PageMetadata({
    title: post.title,
    description: post.description,
    path: `/blog/${post.slug}`,
    image: { url: post0BlogImagePath(post), alt: post.title },
    article: {
      publishedTime: post.publishAt,
      modifiedTime: post0BlogUpdatedOn(post),
    },
  });
}

export default async function Post0BlogPostPage({ params }: Props) {
  const post = findLivePost0BlogPost((await params).slug);
  if (!post) notFound();

  return (
    <Post0Article
      path={`/blog/${post.slug}`}
      section={{ label: 'Blog', path: '/blog' }}
      title={post.title}
      description={post.description}
      answer={<p>{post.answer}</p>}
      answerText={post.answer}
      publishedOn={post0BlogPublishedOn(post)}
      updatedOn={post0BlogUpdatedOn(post)}
      image={post0BlogImagePath(post)}
      faq={post.faq}
      sources={post.sources}
    >
      <Post0Markdown source={post.body} />
    </Post0Article>
  );
}
