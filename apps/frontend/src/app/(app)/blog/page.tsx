import Image from 'next/image';
import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0LinkCard,
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import {
  post0BlogPlatforms,
  post0BlogPublishedLabel,
  post0BlogPublishedOn,
  post0LiveBlogPosts,
} from '@post0/frontend/components/post0-site/blog/post0-blog';
import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import { POST0_GUIDES } from '@post0/frontend/components/post0-site/post0-guides';
import { POST0_TOOLS } from '@post0/frontend/components/post0-site/post0-tools';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { Post0Cover } from '@post0/frontend/components/post0-site/post0-article';
import { post0PageArt } from '@post0/frontend/components/post0-site/post0-art';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = post0PageMetadata({
  title: 'Post0 Blog: Short Video Tips for TikTok, Reels and Shorts',
  description:
    'Answers for creators who post short video to TikTok, Instagram Reels and YouTube Shorts: lengths, sizes, scheduling, captions and growth.',
  path: '/blog',
});

// Evergreen pages shown under the posts, so the blog never looks empty.
const startHere = [
  ...POST0_GUIDES.map((guide) => ({
    href: `/guides/${guide.slug}`,
    label: 'Guide',
    title: guide.title,
  })),
  ...POST0_TOOLS.map((tool) => ({
    href: `/tools/${tool.slug}`,
    label: 'Free tool',
    title: tool.title,
  })),
  {
    href: '/compare',
    label: 'Compare',
    title: 'Post0 vs Post Bridge, Buffer and Repurpose.io',
  },
];

export default function Post0BlogIndex() {
  const posts = post0LiveBlogPosts();
  return (
    <main className="flex min-h-screen flex-col bg-[#fbfaf7] text-[#151515]">
      <Post0SiteHeader />
      <section className="flex-1 px-6 pb-20 pt-10 md:px-12">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-4xl font-bold leading-tight md:text-5xl">Blog</h1>
          <p className="mt-6 text-lg leading-8 text-[#625f58]">
            Short answers to the questions creators ask about TikTok, Instagram
            Reels and YouTube Shorts. New posts every Monday, Wednesday and
            Friday.
          </p>
          <Post0Cover art={post0PageArt('/blog')} />

          {posts.length > 0 && (
            <div className="mt-10 grid gap-4">
              {posts.map((post) => {
                const art = post0PageArt(`/blog/${post.slug}`);
                return (
                  <Link
                    key={post.slug}
                    href={`/blog/${post.slug}`}
                    className="flex flex-col gap-4 rounded-[8px] border border-[#e5dfd5] bg-white p-5 shadow-sm hover:border-[#151515] sm:flex-row sm:gap-5 sm:p-6"
                  >
                    {art && (
                      <Image
                        src={art.src}
                        alt=""
                        width={art.width}
                        height={art.height}
                        sizes="(min-width: 640px) 176px, 100vw"
                        className="aspect-[16/9] w-full shrink-0 rounded-[6px] bg-[#f4f1ea] object-cover sm:aspect-[4/3] sm:w-44"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm text-[#78716c]">
                          <time dateTime={post0BlogPublishedOn(post)}>
                            {post0BlogPublishedLabel(post)}
                          </time>
                        </p>
                        <div className="flex items-center gap-1.5">
                          {post0BlogPlatforms(post).map((identifier) => (
                            <PlatformIcon
                              key={identifier}
                              identifier={identifier}
                              size={29}
                            />
                          ))}
                        </div>
                      </div>
                      <h2 className="mt-2 text-lg font-semibold leading-snug sm:text-xl">
                        {post.title}
                      </h2>
                      <p className="mt-2 line-clamp-2 leading-7 text-[#625f58]">
                        {post.answer}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          <h2 className="mt-14 text-2xl font-bold">Start here</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {startHere.map((item) => (
              <Post0LinkCard key={item.href} {...item} />
            ))}
          </div>
        </div>
      </section>
      <Post0SiteFooter />
    </main>
  );
}
