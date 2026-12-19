import Image from 'next/image';
import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import { Table } from '@post0/frontend/components/post0-site/post0-article';
import {
  POST0_COMPARISONS,
  POST0_OVERVIEW,
  post0ComparisonLogo,
} from '@post0/frontend/components/post0-site/post0-comparisons';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';

export const metadata: Metadata = post0PageMetadata({
  title: 'Post0 Alternatives and Comparisons',
  description:
    'Honest comparisons of Post0 with Hootsuite, Buffer, Later, Publer, Repurpose.io, Postiz, Post Bridge and more: pricing, accounts, platforms and who each fits.',
  path: '/compare',
});

const ToolName = ({ logo, name }: { logo: string; name: string }) => (
  <span className="flex items-center gap-2 font-semibold">
    <Image
      src={logo}
      alt=""
      width={20}
      height={20}
      className="h-5 w-5 shrink-0 rounded-[4px] object-contain"
    />
    {name}
  </span>
);

export default function Post0CompareIndex() {
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0SiteHeader />
      <section className="px-6 pb-20 pt-10 md:px-12">
        <div className="mx-auto max-w-5xl">
          <h1 className="text-4xl font-bold leading-tight md:text-5xl">
            Compare Post0
          </h1>
          <p className="mt-6 text-lg leading-8 text-[#625f58]">
            Side-by-side comparisons with real prices from each company’s own
            pricing page, including where the other tool is the better pick.
          </p>
          <h2 className="mt-10 text-2xl font-semibold">
            All tools at a glance
          </h2>
          <Table
            caption="Prices in USD from each company’s pricing page. Open a comparison for the full details and the date each was checked."
            head={['Tool', 'Free option', 'Paid plans from', 'Best for']}
            rows={[
              [
                <ToolName key="post0" logo="/post0/logo.svg" name="Post0" />,
                POST0_OVERVIEW.free,
                POST0_OVERVIEW.paidFrom,
                POST0_OVERVIEW.bestFor,
              ],
              ...POST0_COMPARISONS.map((item) => [
                <Link
                  key={item.slug}
                  href={`/compare/${item.slug}`}
                  className="underline-offset-4 hover:underline"
                >
                  <ToolName
                    logo={post0ComparisonLogo(item.slug)}
                    name={item.name}
                  />
                </Link>,
                item.overview.free,
                item.overview.paidFrom,
                item.overview.bestFor,
              ]),
            ]}
          />
          <h2 className="mt-14 text-2xl font-semibold">Compare one by one</h2>
          <div className="mt-6 grid gap-4">
            {POST0_COMPARISONS.map((item) => (
              <Link
                key={item.slug}
                href={`/compare/${item.slug}`}
                className="flex gap-4 rounded-[8px] border border-[#e5dfd5] bg-white p-6 shadow-sm hover:border-[#151515]"
              >
                <Image
                  src={post0ComparisonLogo(item.slug)}
                  alt=""
                  width={40}
                  height={40}
                  className="h-10 w-10 shrink-0 rounded-[8px] object-contain"
                />
                <div>
                  <h2 className="text-xl font-semibold">
                    Post0 vs {item.name}
                  </h2>
                  <p className="mt-2 leading-7 text-[#625f58]">{item.answer}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <Post0SiteFooter />
    </main>
  );
}
