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
  POST0_WEAK_SPOTS,
  post0ComparisonLogo,
} from '@post0/frontend/components/post0-site/post0-comparisons';
import { post0PageMetadata } from '@post0/frontend/components/post0-site/post0-site.schema';
import { Post0SchedulerPicker } from '@post0/frontend/components/post0-site/post0-scheduler-picker';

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

const Badge = ({ children }: { children: string }) => (
  <span className="inline-flex whitespace-nowrap rounded-full bg-[#f4f1ea] px-2.5 py-1 text-xs font-semibold text-[#3f3b35]">
    {children}
  </span>
);

const TOOLS = [
  {
    slug: '',
    name: 'Post0',
    logo: '/post0/logo.svg',
    overview: POST0_OVERVIEW,
  },
  ...POST0_COMPARISONS.map((item) => ({
    slug: item.slug,
    name: item.name,
    logo: post0ComparisonLogo(item.slug),
    overview: item.overview,
  })),
];

const BY_PRICE = [...TOOLS].sort(
  (a, b) => a.overview.paidFromUsd - b.overview.paidFromUsd
);
const MAX_PRICE = Math.max(...TOOLS.map((tool) => tool.overview.paidFromUsd));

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
          <p className="mt-4 rounded-[8px] border border-[#e5dfd5] bg-white px-4 py-3 text-sm leading-6 text-[#625f58]">
            We make Post0, so read this with that in mind. We recommend it only
            for one thing: posting the same short video to your own TikTok,
            Instagram and YouTube. For everything else, another tool here is
            likely the better pick, and we say which.
          </p>

          <h2 className="mt-12 text-2xl font-semibold">
            Which one should I pick?
          </h2>
          <p className="mt-3 leading-7 text-[#625f58]">
            Answer a few questions and we’ll name the tool that fits, with the
            reasons.
          </p>
          <div className="mt-6">
            <Post0SchedulerPicker />
          </div>

          <h2 className="mt-14 text-2xl font-semibold">Every tool, in short</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {TOOLS.map((tool) => {
              const isPost0 = !tool.slug;
              return (
                <Link
                  key={tool.name}
                  href={isPost0 ? '/pricing' : `/compare/${tool.slug}`}
                  className={`flex flex-col rounded-[12px] bg-white p-5 hover:border-[#151515] ${
                    isPost0
                      ? 'border-2 border-[#151515]'
                      : 'border border-[#e5dfd5]'
                  }`}
                >
                  <ToolName logo={tool.logo} name={tool.name} />
                  <div className="mt-3">
                    <Badge>{tool.overview.badge}</Badge>
                  </div>
                  <p className="mt-4 text-xs uppercase text-[#78716c]">
                    Best for
                  </p>
                  <p className="mt-1 leading-6">{tool.overview.bestFor}</p>
                  <p className="mt-auto pt-4 text-sm text-[#625f58]">
                    {isPost0 ? 'See pricing' : `Post0 vs ${tool.name}`} →
                  </p>
                </Link>
              );
            })}
          </div>

          <h2 className="mt-14 text-2xl font-semibold">Cheapest paid plan</h2>
          <p className="mt-3 leading-7 text-[#625f58]">
            The lowest monthly price each company advertises, often when billed
            yearly. Some charge per channel, account or user, so a bigger setup
            costs more than the bar shows. See{' '}
            <Link
              href="/guides/how-much-does-a-social-media-scheduler-cost"
              className="underline underline-offset-4"
            >
              what each tool costs for 1, 3 and 10 accounts
            </Link>
            .
          </p>
          <div className="mt-6 space-y-3 rounded-[12px] border border-[#e5dfd5] bg-white p-5">
            {BY_PRICE.map((tool) => (
              <div
                key={tool.name}
                className="grid gap-1 sm:grid-cols-[9rem_1fr] sm:items-center sm:gap-4"
              >
                <ToolName logo={tool.logo} name={tool.name} />
                <div className="flex items-center gap-3">
                  <div className="h-3 flex-1 rounded-full bg-[#f4f1ea]">
                    <div
                      className={`h-3 rounded-full ${
                        tool.slug ? 'bg-[#a8a29e]' : 'bg-[#151515]'
                      }`}
                      style={{
                        width: `${Math.max(
                          3,
                          (tool.overview.paidFromUsd / MAX_PRICE) * 100
                        )}%`,
                      }}
                    />
                  </div>
                  <span className="w-16 shrink-0 text-right text-sm font-semibold tabular-nums">
                    ${tool.overview.paidFromUsd}
                  </span>
                </div>
                <p className="text-xs text-[#78716c] sm:col-start-2">
                  {tool.overview.paidFrom}
                </p>
              </div>
            ))}
          </div>

          <h2 className="mt-14 text-2xl font-semibold">
            Where Post0 falls short
          </h2>
          <ul className="mt-4 space-y-2 rounded-[12px] border border-[#e5dfd5] bg-white p-5 leading-7 text-[#3f3b35]">
            {POST0_WEAK_SPOTS.map((item) => (
              <li key={item} className="flex gap-3">
                <span aria-hidden className="text-[#78716c]">
                  ✕
                </span>
                {item}
              </li>
            ))}
          </ul>

          <h2 className="mt-14 text-2xl font-semibold">
            All tools at a glance
          </h2>
          <Table
            caption="Prices in USD from each company’s pricing page. Open a comparison for the full details and the date each was checked."
            head={['Tool', 'Free option', 'Paid plans from', 'Best for']}
            rows={TOOLS.map((tool) => [
              tool.slug ? (
                <Link
                  key={tool.slug}
                  href={`/compare/${tool.slug}`}
                  className="underline-offset-4 hover:underline"
                >
                  <ToolName logo={tool.logo} name={tool.name} />
                </Link>
              ) : (
                <ToolName key="post0" logo={tool.logo} name={tool.name} />
              ),
              tool.overview.free,
              tool.overview.paidFrom,
              tool.overview.bestFor,
            ])}
          />
        </div>
      </section>
      <Post0SiteFooter />
    </main>
  );
}
