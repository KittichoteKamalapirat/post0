import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import { POST0_TOOLS } from '@post0/frontend/components/post0-site/post0-tools';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { Post0Cover } from '@post0/frontend/components/post0-site/post0-article';
import { post0PageArt } from '@post0/frontend/components/post0-site/post0-art';

export const metadata: Metadata = post0PageMetadata({
  title: 'Free Social Media Tools for TikTok, Instagram, YouTube and LinkedIn',
  description:
    'Free tools for creators: video specs, safe zones, captions, best time to post, Instagram grids and carousels, LinkedIn formatting and YouTube titles. No signup.',
  path: '/tools',
});

export default function Post0ToolsIndex() {
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0SiteHeader />
      <section className="px-6 pb-20 pt-10 md:px-12">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-4xl font-bold leading-tight md:text-5xl">
            Free tools
          </h1>
          <p className="mt-6 text-lg leading-8 text-[#625f58]">
            Small tools for getting posts ready for TikTok, Instagram, YouTube
            and LinkedIn. No signup, and your files never leave your browser.
          </p>
          <Post0Cover art={post0PageArt('/tools')} />
          <div className="mt-10 grid gap-4">
            {POST0_TOOLS.map((tool) => (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="rounded-[8px] border border-[#e5dfd5] bg-white p-6 shadow-sm hover:border-[#151515]"
              >
                <h2 className="text-xl font-semibold">{tool.title}</h2>
                <p className="mt-2 leading-7 text-[#625f58]">{tool.summary}</p>
              </Link>
            ))}
          </div>

          <h2 className="mt-14 text-2xl font-semibold">Post it everywhere</h2>
          <p className="mt-3 leading-7 text-[#625f58]">
            Once the video is ready, see{' '}
            <Link
              href="/guides/post-one-video-to-tiktok-instagram-youtube"
              className="underline"
            >
              how to post one video to TikTok, Instagram and YouTube
            </Link>{' '}
            at the same time.
          </p>
        </div>
      </section>
      <Post0SiteFooter />
    </main>
  );
}
