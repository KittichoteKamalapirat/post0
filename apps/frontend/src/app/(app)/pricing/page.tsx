import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0JsonLd,
  Post0SiteFooter,
  Post0SiteHeader,
  post0PrimaryButton,
  post0SecondaryButton,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import {
  POST0_CORE_PLATFORMS,
  POST0_FAQ,
  POST0_FREE,
  POST0_LIMITS,
  POST0_PRO_PLANS,
  POST0_SITE,
  joinWithAnd,
} from '@post0/frontend/components/post0-site/post0-site.config';
import {
  post0Graph,
  post0OrganizationSchema,
  post0PageMetadata,
  post0SoftwareSchema,
} from '@post0/frontend/components/post0-site/post0-site.schema';

export const metadata: Metadata = post0PageMetadata({
  title: `Post0 Pricing: ${POST0_FREE.videosPerMonth} Free Videos a Month, Pro ${POST0_PRO_PLANS[0].price}/month`,
  description: `Post ${POST0_FREE.videosPerMonth} videos a month to TikTok, Reels and Shorts for free, on as many channels as you like. Post0 Pro removes the limit for ${POST0_PRO_PLANS[0].price} a month or ${POST0_PRO_PLANS[1].price} a year.`,
  path: '/pricing',
});

const appLive = !!POST0_SITE.appStoreUrl;

const freeFeatures = [
  `${POST0_FREE.videosPerMonth} videos a month`,
  'Unlimited channels',
  `Up to ${POST0_LIMITS.destinationsPerBatch} destinations per video`,
  'Post now or schedule',
  'Unlimited drafts',
  'Official OAuth sign-in for every account',
];

const proFeatures = [
  'Unlimited videos',
  'Unlimited channels',
  `Up to ${POST0_LIMITS.destinationsPerBatch} destinations per video`,
  'Per-platform settings and results',
  'Post from ChatGPT, Claude and other AI assistants',
];

const pricingQuestions = POST0_FAQ.filter((item) =>
  [
    'How much does Post0 cost?',
    'Can I schedule posts for later?',
    'Can I connect several accounts on the same platform?',
  ].includes(item.question)
);

export default function Post0PricingPage() {
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0JsonLd
        data={post0Graph(post0OrganizationSchema, post0SoftwareSchema)}
      />
      <Post0SiteHeader />

      <section className="px-6 pb-16 pt-10 md:px-12">
        <div className="mx-auto max-w-6xl">
          <h1 className="max-w-3xl text-4xl font-bold leading-tight md:text-6xl">
            Post0 pricing
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-[#625f58]">
            Post {POST0_FREE.videosPerMonth} videos a month to{' '}
            {joinWithAnd(POST0_CORE_PLATFORMS)} for free, on as many channels
            as you like. Post0 Pro is {POST0_PRO_PLANS[0].price} a month or{' '}
            {POST0_PRO_PLANS[1].price} a year and removes the limit.
            {appLive
              ? ' Pro is billed through Apple in the Post0 iPhone app.'
              : ' Pro launches with the Post0 iPhone app, which is coming soon to the App Store.'}
          </p>

          <div className="mt-12 grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
            <article className="flex flex-col rounded-[8px] border border-[#e5dfd5] bg-white p-6 shadow-sm sm:p-8">
              <h2 className="text-2xl font-bold">Free</h2>
              <p className="mt-2 text-4xl font-bold">$0</p>
              <p className="mt-2 text-[#625f58]">
                For creators posting a video or so a week.
              </p>
              <ul className="mb-8 mt-6 space-y-3 text-[#3f3b35]">
                {freeFeatures.map((feature) => (
                  <li key={feature} className="flex gap-3">
                    <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#151515]" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link
                href="/auth/login"
                className={`${post0SecondaryButton} mt-auto w-full`}
              >
                Start free
              </Link>
            </article>

            <article className="rounded-[8px] border border-[#151515] bg-white p-6 shadow-sm sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <h2 className="whitespace-nowrap text-2xl font-bold">
                  Post0 Pro
                </h2>
                {!appLive && (
                  <span className="whitespace-nowrap rounded-full bg-[#f4f1ea] px-3 py-1 text-xs font-semibold text-[#5b554c]">
                    Coming with the iPhone app
                  </span>
                )}
              </div>
              <div className="mt-6 grid divide-y divide-[#e5dfd5] border-y border-[#e5dfd5] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                {POST0_PRO_PLANS.map((plan) => (
                  <div
                    key={plan.id}
                    className="py-4 sm:px-5 sm:py-5 sm:first:ps-0 sm:last:pe-0"
                  >
                    <p className="text-sm font-semibold text-[#78716c]">
                      {plan.label}
                    </p>
                    <p className="mt-1 text-2xl font-bold">
                      {plan.price}
                      <span className="text-sm font-medium text-[#78716c]">
                        /{plan.period}
                      </span>
                    </p>
                    <p className="mt-2 text-sm leading-6 text-[#625f58]">
                      {plan.note}
                    </p>
                  </div>
                ))}
              </div>
              <ul className="mt-6 grid gap-3 text-[#3f3b35] sm:grid-cols-2">
                {proFeatures.map((feature) => (
                  <li key={feature} className="flex gap-3">
                    <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#151515]" />
                    {feature}
                  </li>
                ))}
              </ul>
              {appLive ? (
                <a
                  href={POST0_SITE.appStoreUrl!}
                  className={`${post0PrimaryButton} mt-8 w-full`}
                >
                  Get Post0 on the App Store
                </a>
              ) : (
                <a
                  href={`mailto:${POST0_SITE.email}?subject=${encodeURIComponent('Tell me when Post0 Pro launches')}`}
                  className={`${post0PrimaryButton} mt-8 w-full`}
                >
                  Email me when Pro launches
                </a>
              )}
            </article>
          </div>

          <p className="mt-6 text-sm text-[#78716c]">
            US prices. The App Store shows the price in your local currency and
            any free trial you are eligible for. Prices checked{' '}
            {POST0_SITE.factsCheckedOn}.
          </p>
        </div>
      </section>

      <section className="border-t border-[#e5dfd5] bg-white px-6 py-16 md:px-12">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-3xl font-bold">Pricing questions</h2>
          <div className="mt-8 divide-y divide-[#e5dfd5] border-y border-[#e5dfd5]">
            {pricingQuestions.map((item) => (
              <div key={item.question} className="py-5">
                <h3 className="font-semibold">{item.question}</h3>
                <p className="mt-2 leading-7 text-[#625f58]">{item.answer}</p>
              </div>
            ))}
          </div>
          <Link
            href="/faq"
            className="mt-6 inline-block text-sm font-semibold underline underline-offset-4"
          >
            All questions
          </Link>
        </div>
      </section>

      <Post0SiteFooter />
    </main>
  );
}
