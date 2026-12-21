import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0LinkCard,
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import { POST0_GUIDES } from '@post0/frontend/components/post0-site/post0-guides';
import { POST0_TOOLS } from '@post0/frontend/components/post0-site/post0-tools';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { post0LiveBlogPosts } from '@post0/frontend/components/post0-site/blog/post0-blog';
import { Post0Cover } from '@post0/frontend/components/post0-site/post0-article';
import { post0PageArt } from '@post0/frontend/components/post0-site/post0-art';

// The blog list below changes as scheduled posts go live.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = post0PageMetadata({
  title: 'Guides for Posting Short Video to TikTok, Reels and Shorts',
  description:
    'Practical guides for creators who post the same short video to TikTok, Instagram Reels and YouTube Shorts: specs, cross-posting and scheduling.',
  path: '/guides',
});

export default function Post0GuidesIndex() {
  const latestPosts = post0LiveBlogPosts().slice(0, 6);
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0SiteHeader />
      <section className="px-6 pb-20 pt-10 md:px-12">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-4xl font-bold leading-tight md:text-5xl">
            Guides
          </h1>
          <p className="mt-6 text-lg leading-8 text-[#625f58]">
            How to get one short video onto TikTok, Instagram Reels and YouTube
            Shorts without redoing the work three times.
          </p>
          <Post0Cover art={post0PageArt('/guides')} />
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {POST0_GUIDES.map((guide) => (
              <Post0LinkCard
                key={guide.slug}
                href={`/guides/${guide.slug}`}
                label="Guide"
                title={guide.title}
                description={guide.summary}
              />
            ))}
          </div>

          <h2 className="mt-14 text-2xl font-semibold">Free tools</h2>
          <p className="mt-3 leading-7 text-[#625f58]">
            Free, no signup, and they run in your browser.
          </p>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {POST0_TOOLS.map((tool) => (
              <Post0LinkCard
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                label="Free tool"
                title={tool.title}
                description={tool.summary}
              />
            ))}
          </div>

          <h2 className="mt-14 text-2xl font-semibold">Comparing tools</h2>
          <p className="mt-3 leading-7 text-[#625f58]">
            Choosing an app to cross-post short video? The{' '}
            <Link href="/compare" className="underline">
              comparisons
            </Link>{' '}
            put Post0 next to Post Bridge, Buffer and Repurpose.io on price,
            number of accounts and how much control you keep over each post.
          </p>

          {latestPosts.length > 0 && (
            <>
              <h2 className="mt-14 text-2xl font-semibold">
                Quick answers from the blog
              </h2>
              <p className="mt-3 leading-7 text-[#625f58]">
                Short answers to the questions creators ask most about length,
                size and posting on each platform.
              </p>
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {latestPosts.map((post) => (
                  <Post0LinkCard
                    key={post.slug}
                    href={`/blog/${post.slug}`}
                    label="Blog"
                    title={post.title}
                    description={post.shareLine}
                  />
                ))}
              </div>
              <p className="mt-6">
                <Link href="/blog" className="font-medium underline">
                  See all posts
                </Link>
              </p>
            </>
          )}
        </div>
      </section>
      <Post0SiteFooter />
    </main>
  );
}
