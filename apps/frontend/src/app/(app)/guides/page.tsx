import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0SiteFooter,
  Post0SiteHeader,
} from '@gitroom/frontend/components/post0-site/post0-site.chrome';
import { POST0_GUIDES } from '@gitroom/frontend/components/post0-site/post0-guides';
import { post0PageMetadata } from '@gitroom/frontend/components/post0-site/post0-site.schema';

export const metadata: Metadata = post0PageMetadata({
  title: 'Guides for Posting Short Video to TikTok, Reels and Shorts',
  description:
    'Practical guides for creators who post the same short video to TikTok, Instagram Reels and YouTube Shorts: specs, cross-posting and scheduling.',
  path: '/guides',
});

export default function Post0GuidesIndex() {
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
          <div className="mt-10 grid gap-4">
            {POST0_GUIDES.map((guide) => (
              <Link
                key={guide.slug}
                href={`/guides/${guide.slug}`}
                className="rounded-[8px] border border-[#e5dfd5] bg-white p-6 shadow-sm hover:border-[#151515]"
              >
                <h2 className="text-xl font-semibold">{guide.title}</h2>
                <p className="mt-2 leading-7 text-[#625f58]">{guide.summary}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <Post0SiteFooter />
    </main>
  );
}
