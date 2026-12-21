import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import { POST0_PLATFORM_PAGES } from '@post0/frontend/components/post0-site/post0-platforms';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { Post0Cover } from '@post0/frontend/components/post0-site/post0-article';
import { post0PageArt } from '@post0/frontend/components/post0-site/post0-art';

export const metadata: Metadata = post0PageMetadata({
  title: 'Social Media Scheduler for Every Platform',
  description:
    'Schedule posts and videos to TikTok, Instagram, YouTube, Facebook, Threads, LinkedIn, X and Pinterest from one calendar, on the web or iPhone.',
  path: '/schedule',
});

export default function Post0ScheduleIndex() {
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0SiteHeader />
      <section className="px-6 pb-20 pt-10 md:px-12">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-4xl font-bold leading-tight md:text-5xl">
            Schedule posts on every platform
          </h1>
          <p className="mt-6 text-lg leading-8 text-[#625f58]">
            What you can schedule to each network with Post0, what you need
            before you connect, and when the platform’s own scheduler is
            enough.
          </p>
          <Post0Cover art={post0PageArt('/schedule')} />
          <div className="mt-10 grid gap-4">
            {POST0_PLATFORM_PAGES.map((item) => (
              <Link
                key={item.slug}
                href={`/schedule/${item.slug}`}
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
