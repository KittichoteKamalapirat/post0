import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0JsonLd,
  Post0SiteFooter,
  Post0SiteHeader,
  post0SecondaryButton,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import {
  POST0_FAQ,
  POST0_FREE,
  POST0_PRO_PLANS,
  POST0_SITE,
} from '@post0/frontend/components/post0-site/post0-site.config';
import {
  post0Graph,
  post0OrganizationSchema,
  post0PageMetadata,
  post0SoftwareSchema,
} from '@post0/frontend/components/post0-site/post0-site.schema';
import {
  Post0PricingCards,
  Post0PricingLink,
} from '@post0/frontend/components/billing/post0.pricing';
import { Post0Cover } from '@post0/frontend/components/post0-site/post0-article';
import { post0PageCover } from '@post0/frontend/components/post0-site/post0-art';

export const metadata: Metadata = post0PageMetadata({
  title: `Post0 Pricing: ${POST0_FREE.videosPerMonth} Free Videos a Month, Pro ${POST0_PRO_PLANS[0].price}/month`,
  description: `Post ${POST0_FREE.videosPerMonth} videos a month for free, on as many channels as you like. Post0 Pro removes the limit for ${POST0_PRO_PLANS[0].price} a month or ${POST0_PRO_PLANS[1].price} a year.`,
  path: '/pricing',
});

const appLive = !!POST0_SITE.appStoreUrl;
const [monthlyPlan, yearlyPlan] = POST0_PRO_PLANS;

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
        <div className="mx-auto max-w-6xl text-center">
          <h1 className="mx-auto max-w-3xl text-4xl font-bold leading-tight md:text-6xl">
            Post0 pricing
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-[#625f58]">
            Post {POST0_FREE.videosPerMonth} videos a month for free, on as many
            channels as you like. Post0 Pro is {POST0_PRO_PLANS[0].price} a
            month or {POST0_PRO_PLANS[1].price} a year and removes the limit.
            {appLive
              ? ' Pro is billed through Apple in the Post0 iPhone app.'
              : ' Pro launches with the Post0 iPhone app, which is coming soon to the App Store.'}
          </p>
          <Post0Cover
            art={post0PageCover('/pricing')}
            className="mx-auto max-w-3xl"
          />

          <div className="mx-auto mt-12 max-w-4xl text-left">
            <Post0PricingCards
              prices={{
                monthly: {
                  price: monthlyPlan.price,
                  amount: monthlyPlan.priceValue,
                  period: monthlyPlan.period,
                  note: monthlyPlan.note,
                },
                yearly: {
                  price: yearlyPlan.price,
                  amount: yearlyPlan.priceValue,
                  period: yearlyPlan.period,
                  note: yearlyPlan.note,
                },
              }}
              proBadge={appLive ? undefined : 'Coming with the iPhone app'}
              freeAction={
                <Link
                  href="/auth/login"
                  className={`${post0SecondaryButton} w-full`}
                >
                  Start free
                </Link>
              }
              proAction={
                appLive ? (
                  <Post0PricingLink href={POST0_SITE.appStoreUrl!} pro={true}>
                    Get Post0 on the App Store
                  </Post0PricingLink>
                ) : (
                  <Post0PricingLink
                    href={`mailto:${
                      POST0_SITE.email
                    }?subject=${encodeURIComponent(
                      'Tell me when Post0 Pro launches'
                    )}`}
                    pro={true}
                  >
                    Email me when Pro launches
                  </Post0PricingLink>
                )
              }
            />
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
