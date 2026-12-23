import { getSiteAccount } from '@post0/frontend/components/post0-site/site-account';
import Image from 'next/image';
import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0EmailLink,
  Post0JsonLd,
  Post0SiteFooter,
  Post0SiteHeader,
  post0PrimaryButton,
  post0SecondaryButton,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import { Table } from '@post0/frontend/components/post0-site/post0-article';
import {
  POST0_COMPARISONS,
  POST0_OVERVIEW,
} from '@post0/frontend/components/post0-site/post0-comparisons';
import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import {
  POST0_FAQ,
  POST0_FREE,
  POST0_LIMITS,
  POST0_PRO_PLANS,
  POST0_SITE,
} from '@post0/frontend/components/post0-site/post0-site.config';
import {
  post0FaqPageSchema,
  post0Graph,
  post0OrganizationSchema,
  post0PageMetadata,
  post0SoftwareSchema,
  post0WebsiteSchema,
} from '@post0/frontend/components/post0-site/post0-site.schema';
import {
  Post0PricingCards,
  Post0PricingLink,
} from '@post0/frontend/components/billing/post0.pricing';

export const metadata: Metadata = post0PageMetadata({
  // TikTok review requires the homepage <title> to match the app name exactly.
  // Once review no longer needs it, switch to a keyword-led title.
  title: 'Post0',
  description: POST0_SITE.description,
  path: '/',
});

// The one call to action, repeated down the page.

// Platforms available on both web and iPhone.
const platformIdentifiers = [
  'tiktok',
  'instagram',
  'youtube',
  'facebook',
  'threads',
  'linkedin',
  'x',
  'pinterest',
];

// Screenshots of the real app, captured from the demo workspace at 2x.
// `width` and `height` are the file's own pixel size.
type Screen = { src: string; alt: string; width: number; height: number };

const heroScreen: Screen = {
  src: '/post0/screens/calendar.webp',
  alt: 'The Post0 calendar showing a week of scheduled and published videos',
  width: 2400,
  height: 1500,
};
const heroPhoneScreen: Screen = {
  src: '/post0/screens/calendar-grid.webp',
  alt: heroScreen.alt,
  width: 1400,
  height: 1283,
};

// Every screenshot has a tighter crop for phones, where the whole window would
// be too small to read.
type Shot = { screen: Screen; phoneScreen: Screen };

const heroShot: Shot = {
  screen: heroScreen,
  phoneScreen: heroPhoneScreen,
};

const features: ({
  label: string;
  title: string;
  detail: string;
} & Shot)[] = [
  {
    label: 'One upload',
    title: `Post one video to up to ${POST0_LIMITS.destinationsPerBatch} accounts at once`,
    detail: `Post0 sends one video to up to ${POST0_LIMITS.destinationsPerBatch} accounts in a single batch. Add your clip and caption, then tick accounts in the Post to list. You can pick two accounts on the same platform.`,
    screen: {
      src: '/post0/screens/post-to.webp',
      alt: 'The Post0 composer with a video, a caption and the Post to list of channels',
      width: 1600,
      height: 1215,
    },
    phoneScreen: {
      src: '/post0/screens/post-to-phone.webp',
      alt: 'The Post0 composer with a video and the Post to list of channels',
      width: 1280,
      height: 956,
    },
  },
  {
    label: 'Checked before posting',
    title: 'See what each platform needs before you post',
    detail:
      'Post0 checks each platform’s settings before you post and marks the channel that is missing something. YouTube wants a title. TikTok asks who can watch. You fix it before the video goes out.',
    screen: {
      src: '/post0/screens/checks.webp',
      alt: 'The Each channel step in Post0: Instagram and Threads are ready, TikTok needs settings',
      width: 1600,
      height: 798,
    },
    phoneScreen: {
      src: '/post0/screens/checks-phone.webp',
      alt: 'The Each channel step in Post0: Instagram and Threads are ready, TikTok needs settings',
      width: 1280,
      height: 532,
    },
  },
  {
    label: 'Results',
    title: 'Know which channel published and which one failed',
    detail:
      'Post0 shows for every channel whether the post published or failed. When one fails, you see the reason on that channel and retry it without posting to the others again.',
    screen: {
      src: '/post0/screens/results.webp',
      alt: 'The Post0 calendar with one failed Facebook post and its retry panel',
      width: 1600,
      height: 1195,
    },
    phoneScreen: {
      src: '/post0/screens/results-phone.webp',
      alt: 'A failed Facebook post in Post0 with its Edit and retry button',
      width: 656,
      height: 1416,
    },
  },
];

const steps = [
  {
    title: 'Connect your accounts',
    detail:
      'Choose a channel and sign in with its official login.',
  },
  {
    title: 'Pick your video',
    detail: 'Upload it once, write the caption and check each channel.',
  },
  {
    title: 'Post now or schedule',
    detail:
      'Publish right away or pick a time, then see the result per channel.',
  },
];

const [monthlyPlan, yearlyPlan] = POST0_PRO_PLANS;

const homeQuestions = [
  ...POST0_FAQ.filter((item) =>
    [
      'Which platforms does Post0 support?',
      'How does Post0 use Google and YouTube APIs?',
      'Does Post0 generate AI videos?',
      'Does Post0 need my social media passwords?',
      'Will cross-posting the same video hurt my reach?',
    ].includes(item.question)
  ),
  // Facts from the Buffer comparison (post0-comparisons.ts).
  {
    question: 'Why use Post0 instead of Buffer?',
    answer: `Buffer is a queue for every kind of post and charges per channel: three channels on Essentials cost $180 a year. Post0 checks each channel’s settings before publishing. Pro costs ${yearlyPlan.price} a year for your accounts.`,
  },
];

// The price table: a few well-known tools; /compare has all of them.
const checkedOn = (date: string) =>
  new Date(date).toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

const priceRows = [
  [
    'Post0',
    POST0_OVERVIEW.free,
    POST0_OVERVIEW.paidFrom,
    <Link key="post0" href="/pricing" className="underline underline-offset-4">
      {checkedOn(POST0_SITE.factsCheckedOn)}
    </Link>,
  ],
  ...POST0_COMPARISONS.filter((item) =>
    ['hootsuite', 'buffer', 'later', 'repurpose-io', 'post-bridge'].includes(
      item.slug
    )
  ).map((item) => [
    <Link
      key={item.slug}
      href={`/compare/${item.slug}`}
      className="underline-offset-4 hover:underline"
    >
      {item.name}
    </Link>,
    item.overview.free,
    item.overview.paidFrom,
    <a
      key={`${item.slug}-source`}
      href={item.pricingUrl}
      aria-label={`${item.name} pricing page, checked ${checkedOn(item.checkedOn)}`}
      className="underline underline-offset-4"
    >
      {checkedOn(item.checkedOn)}
    </a>,
  ]),
];

// A screenshot in a hairline app frame on a warm panel. Phones show the
// phone crop; the other image stays display:none, so lazy loading skips it.
const ScreenFrame = ({
  shot,
  sizes,
  className,
}: {
  shot: Shot;
  sizes: string;
  className?: string;
}) => (
  <div className={`rounded-[22px] bg-[#f1e9dd] p-3 sm:p-6 ${className ?? ''}`}>
    {[shot.phoneScreen, shot.screen].map((screen, index) => (
      <div
        key={screen.src}
        className={`relative overflow-hidden rounded-[14px] border border-[#e5dfd5] bg-white shadow-[0_24px_60px_-28px_rgba(60,48,32,0.35)] ${
          index ? 'hidden sm:block' : 'sm:hidden'
        }`}
      >
        <Image
          src={screen.src}
          alt={screen.alt}
          width={screen.width}
          height={screen.height}
          sizes={index ? sizes : '100vw'}
          className="block h-auto w-full"
        />
        {/* The original 2400×1500 calendar has its old logo at (30, 32). */}
        {screen === heroScreen && (
          <span
            aria-hidden="true"
            className="absolute left-[1.25%] top-[2.13333%] aspect-square w-[2%] bg-[#fbf9f5] bg-[url('/logo.svg')] bg-contain bg-no-repeat"
          />
        )}
      </div>
    ))}
  </div>
);

const FounderAvatar = ({ size }: { size: number }) => (
  <Image
    src={POST0_SITE.founder.photo}
    alt={POST0_SITE.founder.name}
    width={size}
    height={size}
    className="shrink-0 rounded-full border border-[#e5dfd5] bg-white object-cover"
    style={{ width: size, height: size }}
  />
);

export default async function Post0PublicHome() {
  const account = await getSiteAccount();
  const ctaHref = account?.dashboard ?? '/auth/login';
  const ctaLabel = account ? 'Open dashboard' : 'Try Post0 free';
  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0JsonLd
        data={post0Graph(
          post0OrganizationSchema,
          post0WebsiteSchema,
          post0SoftwareSchema,
          post0FaqPageSchema(homeQuestions)
        )}
      />
      <Post0SiteHeader />

      <section className="px-6 pb-16 pt-8 md:px-12 md:pb-24 md:pt-14">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto text-center">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {platformIdentifiers.map((identifier) => (
                <PlatformIcon
                  key={identifier}
                  identifier={identifier}
                  size={29}
                />
              ))}
            </div>
            <h1 className="mt-6 text-[2.5rem] font-bold leading-[1.05] tracking-[-0.02em] md:text-6xl lg:text-[4rem]">
              Upload once.{' '}
              <span className="md:block">
                Publish across your channels.
              </span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-7 text-[#625f58] md:text-xl md:leading-8">
              Post0 publishes your videos to TikTok, Instagram, YouTube and{' '}
              {platformIdentifiers.length - 3} more platforms, now or at the
              time you pick. Photos too, except on YouTube.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <Link
                href={ctaHref}
                className={`${post0PrimaryButton} w-full sm:w-auto`}
              >
                {ctaLabel}
              </Link>
              <Link
                href="/pricing"
                className="text-sm font-semibold underline decoration-[#d9d4ca] underline-offset-4 hover:decoration-[#151515]"
              >
                See pricing
              </Link>
            </div>
            <p className="mt-6 flex items-center justify-center gap-2 text-sm text-[#625f58]">
              <FounderAvatar size={28} />
              Built and supported by {POST0_SITE.founder.name}
            </p>
          </div>

          <ScreenFrame
            shot={heroShot}
            sizes="(min-width: 1100px) 1000px, 100vw"
            className="mx-auto mt-10 max-w-5xl md:mt-14"
          />
        </div>
      </section>

      <section id="features" className="px-6 pb-8 md:px-12">
        <div className="mx-auto grid max-w-6xl gap-16 md:gap-24">
          {features.map((feature, index) => (
            <article
              key={feature.title}
              className="grid items-center gap-8 md:grid-cols-2 md:gap-14"
            >
              <div className={index % 2 ? 'md:order-2' : undefined}>
                <p className="text-sm font-semibold text-[#9a5b2c]">
                  {feature.label}
                </p>
                <h2 className="mt-3 text-3xl font-bold leading-tight tracking-[-0.01em] md:text-[2.5rem]">
                  {feature.title}
                </h2>
                <p className="mt-4 max-w-md leading-7 text-[#625f58] md:text-lg md:leading-8">
                  {feature.detail}
                </p>
              </div>
              <ScreenFrame
                shot={feature}
                sizes="(min-width: 768px) 560px, 100vw"
              />
            </article>
          ))}
        </div>
      </section>

      <section id="ai-assistants" className="px-6 pt-20 md:px-12 md:pt-28">
        <div className="mx-auto grid max-w-6xl items-center gap-8 rounded-[22px] border border-[#e5dfd5] bg-white p-7 sm:p-10 md:grid-cols-[1.2fr_0.8fr] md:gap-14">
          <div>
            <p className="text-sm font-semibold text-[#9a5b2c]">
              Works in ChatGPT and Claude
            </p>
            <h2 className="mt-3 text-3xl font-bold leading-tight tracking-[-0.01em] md:text-[2.5rem]">
              Post a video from ChatGPT or Claude
            </h2>
            <p className="mt-4 max-w-xl leading-7 text-[#625f58] md:text-lg md:leading-8">
              Post0 connects to ChatGPT, Claude, Codex, Cursor or any MCP
              client with one URL. Then drop in a video and say where it goes.
              Post0 posts it now or at the time you ask for.
            </p>
            <Link
              href="/mcp"
              className="mt-6 inline-block text-sm font-semibold underline decoration-[#d9d4ca] underline-offset-4 hover:decoration-[#151515]"
            >
              See how to connect it
            </Link>
          </div>
          <blockquote className="rounded-[14px] bg-[#f4f1ea] p-6 text-lg leading-8 text-[#3f3b35]">
            &ldquo;Post this clip to my TikTok and Instagram tonight at 7, and
            to YouTube Shorts with the title &lsquo;Three-minute
            pasta&rsquo;.&rdquo;
          </blockquote>
        </div>
      </section>

      <section id="how-it-works" className="px-6 py-20 md:px-12 md:py-28">
        <div className="mx-auto max-w-6xl">
          <h2 className="max-w-2xl text-3xl font-bold leading-tight tracking-[-0.01em] md:text-[2.5rem]">
            How to post one video to every channel
          </h2>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-[#625f58]">
            Posting a video with Post0 takes three steps: connect your accounts,
            pick the video, then post it now or schedule it.
          </p>
          <ol className="mt-10 grid gap-4 md:grid-cols-3">
            {steps.map((step, index) => (
              <li
                key={step.title}
                className="rounded-[14px] border border-[#e5dfd5] bg-white p-6"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#151515] text-sm font-bold text-white">
                  {index + 1}
                </span>
                <h3 className="mt-5 text-lg font-semibold">{step.title}</h3>
                <p className="mt-2 leading-7 text-[#625f58]">{step.detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="about" className="px-6 pb-20 md:px-12 md:pb-28">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-3xl font-bold leading-tight tracking-[-0.01em] md:text-[2.5rem]">
            What Post0 does, and what it doesn&apos;t
          </h2>
          <div className="mt-6 space-y-4 text-lg leading-8 text-[#3f3b35]">
            <p>
              Post0 is a social media publishing and scheduling app. It uploads
              the photos and videos you choose to the social accounts you
              connect, right away or at the time you pick, and shows whether
              each post went out.
            </p>
            <p>
              When you connect a YouTube channel, Post0 uses Google APIs only to
              identify that channel, upload the videos and thumbnails you
              select, and show your video statistics and channel analytics.
            </p>
            <p>
              Post0 does not generate or edit images or videos with AI. It does
              not use Google APIs to create, alter or distribute AI-generated
              content, including AI-generated non-consensual intimate imagery
              (NCII). Our{' '}
              <Link
                href="/terms"
                className="font-semibold text-[#151515] underline underline-offset-4"
              >
                Terms
              </Link>{' '}
              forbid posting intimate or sexual imagery of anyone without their
              consent, and we close accounts that do. Read how we handle your
              data in our{' '}
              <Link
                href="/privacy"
                className="font-semibold text-[#151515] underline underline-offset-4"
              >
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      <section className="px-6 pb-20 md:px-12 md:pb-28">
        <div className="mx-auto max-w-2xl rounded-[22px] border border-[#e5dfd5] bg-white p-7 sm:p-10">
          <div className="flex items-center gap-4">
            <FounderAvatar size={56} />
            <div>
              <h2 className="text-2xl font-bold">
                Hi, I&apos;m {POST0_SITE.founder.name}
              </h2>
              <p className="text-sm text-[#78716c]">I make Post0</p>
            </div>
          </div>
          <div className="mt-6 space-y-4 text-lg leading-8 text-[#3f3b35]">
            <p>
              I make short videos too, and every one went up three times: once
              in TikTok, once in Instagram, once in YouTube. I got tired of it
              and built Post0 to do the uploading for me.
            </p>
            <p>
              It&apos;s just me working on it, so when you write to support, I
              answer. Tell me what broke or what you want next at{' '}
              <Post0EmailLink className="font-semibold text-[#151515] underline underline-offset-4" />
              .
            </p>
          </div>
        </div>
      </section>

      <section
        id="pricing"
        className="border-y border-[#e5dfd5] bg-white px-6 py-20 md:px-12 md:py-24"
      >
        <div className="mx-auto max-w-6xl text-center">
          <h2 className="text-3xl font-bold leading-tight tracking-[-0.01em] md:text-[2.5rem]">
            Post0 is free for {POST0_FREE.videosPerMonth} videos a month
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg leading-8 text-[#625f58]">
            The free plan covers {POST0_FREE.videosPerMonth} videos a month on
            as many channels as you like, posted now or scheduled. Pro removes
            the monthly limit for {monthlyPlan.price} a month or{' '}
            {yearlyPlan.price} a year.
            {!POST0_SITE.appStoreUrl &&
              ' It launches with the Post0 iPhone app, coming soon to the App Store.'}
          </p>
          <div className="mx-auto mt-10 max-w-4xl text-left">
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
              proBadge={
                POST0_SITE.appStoreUrl
                  ? undefined
                  : 'Coming with the iPhone app'
              }
              freeAction={
                <Link
                  href={ctaHref}
                  className={`${post0SecondaryButton} w-full`}
                >
                  {ctaLabel}
                </Link>
              }
              proAction={
                <Post0PricingLink href="/pricing" pro={true}>
                  See Pro pricing
                </Post0PricingLink>
              }
            />
          </div>
        </div>
      </section>

      <section id="compare" className="px-6 pt-20 md:px-12 md:pt-28">
        <div className="mx-auto max-w-6xl">
          <h2 className="max-w-2xl text-3xl font-bold leading-tight tracking-[-0.01em] md:text-[2.5rem]">
            How Post0&apos;s price compares
          </h2>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-[#625f58]">
            Post0 Pro has one flat price for all your channels, while some other
            schedulers charge per channel or per user. The prices below come
            from each company&apos;s own pricing page.
          </p>
          <Table
            caption="Lowest advertised prices in USD. Each date links to the page it was checked on."
            head={['Tool', 'Free option', 'Paid plans from', 'Price checked']}
            rows={priceRows}
          />
          <Link
            href="/compare"
            className="mt-5 inline-block text-sm font-semibold underline underline-offset-4"
          >
            See all comparisons, and when another tool fits better
          </Link>
        </div>
      </section>

      <section className="px-6 py-20 md:px-12 md:py-28">
        <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[0.8fr_1.2fr]">
          <div>
            <h2 className="text-3xl font-bold leading-tight tracking-[-0.01em] md:text-[2.5rem]">
              Questions from creators
            </h2>
            <Link
              href="/faq"
              className="mt-5 inline-block text-sm font-semibold underline underline-offset-4"
            >
              Read all questions
            </Link>
          </div>
          <div className="divide-y divide-[#e5dfd5] border-y border-[#e5dfd5]">
            {homeQuestions.map((item) => (
              <div key={item.question} className="py-5">
                <h3 className="font-semibold">{item.question}</h3>
                <p className="mt-2 leading-7 text-[#625f58]">{item.answer}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-4 pb-16 md:px-12 md:pb-24">
        <div className="mx-auto flex max-w-6xl flex-col items-center rounded-[28px] bg-post0-ink px-6 py-16 text-center text-post0-canvas md:py-20">
          <Image
            src="/post0/logo.svg"
            alt=""
            width={56}
            height={56}
            className="h-14 w-14 rounded-[14px]"
          />
          <h2 className="mt-6 max-w-2xl text-3xl font-bold leading-tight tracking-[-0.01em] md:text-5xl">
            Post your next video everywhere at once
          </h2>
          <p className="mt-4 max-w-md text-lg leading-7 text-post0-chevron">
            Connect your channels and post your next{' '}
            {POST0_FREE.videosPerMonth} videos for free.
          </p>
          <Link
            href={ctaHref}
            className={`${post0SecondaryButton} mt-8 border-transparent`}
          >
            {ctaLabel}
          </Link>
        </div>
      </section>

      <Post0SiteFooter />
    </main>
  );
}
