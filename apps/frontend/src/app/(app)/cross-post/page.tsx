import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import { POST0_CROSS_POSTS } from '@post0/frontend/components/post0-site/post0-cross-post';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { Post0Cover } from '@post0/frontend/components/post0-site/post0-article';
import { post0PageArt } from '@post0/frontend/components/post0-site/post0-art';

export const metadata: Metadata = post0PageMetadata({
  title: 'Cross-Post Videos Between TikTok, Reels and Shorts',
  description:
    'Step-by-step guides to move a video between TikTok, Instagram Reels and YouTube Shorts without watermarks, with each platform’s limits side by side.',
  path: '/cross-post',
});

export default function Post0CrossPostIndex() {
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0SiteHeader />
      <section className="px-6 pb-20 pt-10 md:px-12">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-4xl font-bold leading-tight md:text-5xl">
            Cross-post your videos
          </h1>
          <p className="mt-6 text-lg leading-8 text-[#625f58]">
            How to get a video from one platform onto another without a
            watermark, and what changes on the way.
          </p>
          <Post0Cover art={post0PageArt('/cross-post')} />
          <div className="mt-10 grid gap-4">
            {POST0_CROSS_POSTS.map((item) => (
              <Link
                key={item.slug}
                href={`/cross-post/${item.slug}`}
                className="rounded-[8px] border border-[#e5dfd5] bg-white p-6 shadow-sm hover:border-[#151515]"
              >
                <h2 className="text-xl font-semibold">{item.title}</h2>
                <p className="mt-2 leading-7 text-[#625f58]">{item.answer}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <Post0SiteFooter />
    </main>
  );
}
