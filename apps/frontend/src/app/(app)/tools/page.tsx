import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0SiteFooter,
  Post0SiteHeader,
} from '@gitroom/frontend/components/post0-site/post0-site.chrome';
import { POST0_TOOLS } from '@gitroom/frontend/components/post0-site/post0-tools';
import { post0PageMetadata } from '@gitroom/frontend/components/post0-site/post0-site.schema';

export const metadata: Metadata = post0PageMetadata({
  title: 'Free Tools for TikTok, Instagram Reels and YouTube Shorts',
  description:
    'Free tools for short video creators: check video specs, safe zones, captions and hashtags, and the best time to post. No signup, runs in your browser.',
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
            Small tools for getting one short video ready for TikTok, Instagram
            Reels and YouTube Shorts. No signup, and your files never leave your
            browser.
          </p>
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
