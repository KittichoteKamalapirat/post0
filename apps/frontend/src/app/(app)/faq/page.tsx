import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0JsonLd,
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import {
  POST0_FAQ,
  POST0_SITE,
} from '@post0/frontend/components/post0-site/post0-site.config';
import {
  post0FaqSchema,
  post0Graph,
  post0OrganizationSchema,
  post0PageMetadata,
} from '@post0/frontend/components/post0-site/post0-site.schema';
import { Post0Cover } from '@post0/frontend/components/post0-site/post0-article';
import { post0PageArt } from '@post0/frontend/components/post0-site/post0-art';

export const metadata: Metadata = post0PageMetadata({
  title: 'Post0 FAQ: Social Platforms, Scheduling and Account Access',
  description:
    'Learn where you can publish with Post0, how scheduling and pricing work, and how Post0 uses Google APIs and AI assistants.',
  path: '/faq',
});

export default function Post0FaqPage() {
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0JsonLd data={post0Graph(post0OrganizationSchema, post0FaqSchema)} />
      <Post0SiteHeader />

      <section className="px-6 pb-20 pt-10 md:px-12">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-4xl font-bold leading-tight md:text-6xl">
            Frequently asked questions
          </h1>
          <p className="mt-6 text-lg leading-8 text-[#625f58]">
            {POST0_SITE.description}
          </p>
          <Post0Cover art={post0PageArt('/faq')} />

          <div className="mt-10 divide-y divide-[#e5dfd5] border-y border-[#e5dfd5]">
            {POST0_FAQ.map((item) => (
              <section key={item.question} className="py-6">
                <h2 className="text-xl font-semibold">{item.question}</h2>
                <p className="mt-3 leading-7 text-[#625f58]">{item.answer}</p>
              </section>
            ))}
          </div>

          <p className="mt-8 text-[#625f58]">
            Still have a question? Email{' '}
            <a
              href={`mailto:${POST0_SITE.email}`}
              className="font-semibold text-[#151515] underline underline-offset-4"
            >
              {POST0_SITE.email}
            </a>{' '}
            or see{' '}
            <Link
              href="/pricing"
              className="font-semibold text-[#151515] underline underline-offset-4"
            >
              pricing
            </Link>
            .
          </p>
        </div>
      </section>

      <Post0SiteFooter />
    </main>
  );
}
