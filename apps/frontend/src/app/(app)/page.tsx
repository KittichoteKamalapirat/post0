import { getSiteAccount } from '@post0/frontend/components/post0-site/site-account';
import Image from 'next/image';
import Link from 'next/link';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Post0AppStoreBadge } from '@post0/frontend/components/post0-site/post0-app-store';
import {
  Post0EmailLink,
  Post0JsonLd,
  Post0SiteFooter,
  Post0SiteHeader,
  post0PrimaryButton,
  post0SecondaryButton,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import {
  POST0_SHOTS,
  Post0ScreenFrame,
  type Post0Shot,
} from '@post0/frontend/components/post0-site/post0-screens';
import {
  POST0_COMPARISONS,
  POST0_OVERVIEW,
  post0ComparisonLogo,
} from '@post0/frontend/components/post0-site/post0-comparisons';
import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import { Post0AssistantLogos } from '@post0/frontend/components/post0-site/post0-mcp-setup';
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

const appStoreId = POST0_SITE.appStoreUrl?.match(/\/id(\d+)/)?.[1];

export const metadata: Metadata = {
  ...post0PageMetadata({
    // TikTok review requires the homepage <title> to match the app name
    // exactly. Once review no longer needs it, switch to a keyword-led title.
    title: 'Post0',
    description: POST0_SITE.description,
    path: '/',
  }),
  // Safari on iPhone shows its own App Store banner for the app.
  ...(appStoreId ? { itunes: { appId: appStoreId } } : {}),
};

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

const features: ({
  label: string;
  title: string;
  detail: string;
} & Post0Shot)[] = [
  {
    label: 'One upload',
    title: `Post one video to up to ${POST0_LIMITS.destinationsPerBatch} accounts at once`,
    detail: `Post0 sends one video to up to ${POST0_LIMITS.destinationsPerBatch} accounts in a single batch. Add your clip and caption, then tick accounts in the Post to list. You can pick two accounts on the same platform.`,
    ...POST0_SHOTS.postTo,
  },
  {
    label: 'Checked before posting',
    title: 'See what each platform needs before you post',
    detail:
      'Post0 checks each platform’s settings before you post and marks the channel that is missing something. YouTube wants a title. TikTok asks who can watch. You fix it before the video goes out.',
    ...POST0_SHOTS.checks,
  },
  {
    label: 'Results',
    title: 'Know which channel published and which one failed',
    detail:
      'Post0 shows for every channel whether the post published or failed. When one fails, you see the reason on that channel and retry it without posting to the others again.',
    ...POST0_SHOTS.results,
  },
];

// The developer band near the end of the page links into /developers.
const developerLinks = [
  { href: '/developers#api', label: 'API docs' },
  { href: '/developers#cli', label: 'CLI' },
  { href: '/developers#n8n', label: 'n8n node' },
  { href: '/mcp', label: 'MCP server' },
];

const steps = [
  {
    title: 'Connect your accounts',
    detail: 'Choose a channel and sign in with its official login.',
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

// Real screens of Post0 for iPhone (simulator captures with the staub.stats
// demo account), in the device frame Apple provides. Apple's guidelines: show them whole, never
// tilted, cropped or with an added shadow.
const iPhoneScreens = {
  compose: {
    src: '/post0/iphone/compose.webp',
    alt: 'Writing a new post with a video in Post0 for iPhone',
  },
  calendar: {
    src: '/post0/iphone/calendar.webp',
    alt: 'The Post0 calendar on iPhone with scheduled posts',
  },
  results: {
    src: '/post0/iphone/results.webp',
    alt: 'Post0 for iPhone showing the post went live on Instagram, TikTok and YouTube',
  },
};

const IPhoneScreen = ({
  screen,
  className,
  priority,
}: {
  screen: { src: string; alt: string };
  className?: string;
  priority?: boolean;
}) => (
  <Image
    src={screen.src}
    alt={screen.alt}
    width={612}
    height={1291}
    sizes="240px"
    priority={priority}
    className={`block h-auto ${className ?? ''}`}
  />
);

const iPhonePoints = [
  {
    title: 'Your calendar in your pocket.',
    detail: 'See every scheduled and published post by day.',
  },
  {
    title: 'Post now or pick a time.',
    detail: 'Times follow your own time zone.',
  },
  {
    title: 'Know what went live.',
    detail: 'Each channel reports back on its own.',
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

// The homepage price comparison: Post0 first, then the schedulers people
// most often weigh it against. Each price links to the page it came from.
const priceTools = [
  {
    key: 'post0',
    name: 'Post0',
    logo: '/post0/logo.svg',
    href: '/pricing',
    free: POST0_OVERVIEW.free,
    paidFrom: POST0_OVERVIEW.paidFrom,
    sourceHref: '/pricing',
    sourceLabel: 'Post0 pricing',
    checked: POST0_SITE.factsCheckedOn,
  },
  ...POST0_COMPARISONS.filter((item) =>
    ['hootsuite', 'buffer', 'later', 'repurpose-io', 'post-bridge'].includes(
      item.slug
    )
  ).map((item) => ({
    key: item.slug,
    name: item.name,
    logo: post0ComparisonLogo(item.slug),
    href: `/compare/${item.slug}`,
    free: item.overview.free,
    paidFrom: item.overview.paidFrom,
    sourceHref: item.pricingUrl,
    sourceLabel: `${item.name} pricing page`,
    checked: item.checkedOn,
  })),
];

const PriceCompare = () => (
  <div className="mt-10 overflow-hidden rounded-[18px] border border-[#e5dfd5] bg-white">
    <div className="hidden grid-cols-[1.1fr_1.3fr_1.4fr] gap-6 border-b border-[#efeae2] px-6 py-3 text-xs font-semibold text-[#8a847a] md:grid">
      <span>Tool</span>
      <span>Free option</span>
      <span>Paid plans from (USD)</span>
    </div>
    <ul className="divide-y divide-[#efeae2]">
      {priceTools.map((tool) => {
        const isPost0 = tool.key === 'post0';
        return (
          <li
            key={tool.key}
            className={`grid gap-3 px-6 py-5 md:grid-cols-[1.1fr_1.3fr_1.4fr] md:items-center md:gap-6 ${
              isPost0 ? 'bg-[#f6f2ea]' : ''
            }`}
          >
            <Link
              href={tool.href}
              className="flex items-center gap-3 font-semibold underline-offset-4 hover:underline"
            >
              <Image
                src={tool.logo}
                alt=""
                width={32}
                height={32}
                className="h-8 w-8 shrink-0 rounded-[8px] border border-[#ece6dc] bg-white object-contain p-1"
              />
              <span>{tool.name}</span>
              {isPost0 && (
                <span className="rounded-full bg-[#151515] px-2 py-0.5 text-[11px] font-semibold text-white">
                  One flat price
                </span>
              )}
            </Link>
            <div className="text-[#3f3b35]">
              <span className="text-xs font-semibold text-[#8a847a] md:hidden">
                Free option{' '}
              </span>
              <span className="block md:inline">{tool.free}</span>
            </div>
            <div>
              <span className="text-xs font-semibold text-[#8a847a] md:hidden">
                Paid plans from{' '}
              </span>
              <span
                className={`block ${isPost0 ? 'font-bold text-[#151515]' : 'text-[#3f3b35]'}`}
              >
                {tool.paidFrom}
              </span>
              <a
                href={tool.sourceHref}
                aria-label={`${tool.sourceLabel}, checked ${checkedOn(tool.checked)}`}
                className="mt-1 inline-block text-xs text-[#8a847a] underline underline-offset-4 hover:text-[#151515]"
              >
                Checked {checkedOn(tool.checked)}
              </a>
            </div>
          </li>
        );
      })}
    </ul>
  </div>
);

// Shown next to the sign-up buttons. Pro is billed through the App Store or
// RevenueCat Web Billing, and both let people cancel any time.
const signupTerms = `Free for ${POST0_FREE.videosPerMonth} videos a month. No card needed. Cancel Pro anytime.`;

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
  // iPhone visitors get the App Store first; Android visitors get no badge.
  const userAgent = (await headers()).get('user-agent') ?? '';
  const appLive = !!POST0_SITE.appStoreUrl;
  const onIPhone = appLive && /iPhone|iPad|iPod/.test(userAgent);
  const showBadge = appLive && !/Android/.test(userAgent);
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
              <span className="md:block">Publish across your channels.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-7 text-[#625f58] md:text-xl md:leading-8">
              Post0 publishes your videos to TikTok, Instagram, YouTube and{' '}
              {platformIdentifiers.length - 3} more platforms, now or at the
              time you pick. Photos too, except on YouTube.
            </p>
            {onIPhone ? (
              <div className="mt-8 flex flex-col items-center gap-3">
                <Post0AppStoreBadge placement="home_hero_iphone" height={54} />
                <Link
                  href={ctaHref}
                  className={`${post0SecondaryButton} w-full`}
                >
                  {account ? ctaLabel : 'Or try Post0 free on the web'}
                </Link>
              </div>
            ) : (
              <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
                <Link
                  href={ctaHref}
                  className={`${post0PrimaryButton} w-full sm:w-auto`}
                >
                  {ctaLabel}
                </Link>
                {showBadge && (
                  <Post0AppStoreBadge
                    placement="home_hero"
                    height={46}
                    className="px-3"
                  />
                )}
              </div>
            )}
            <p className="mt-4 text-sm leading-6 text-[#625f58]">
              {!account && `${signupTerms} `}
              {appLive && 'Same account on the web and on iPhone. '}
              <Link
                href="/pricing"
                className="font-semibold text-[#151515] underline decoration-[#d9d4ca] underline-offset-4 hover:decoration-[#151515]"
              >
                See pricing
              </Link>
            </p>
          </div>

          {onIPhone ? (
            <div className="mx-auto mt-10 flex max-w-md justify-center rounded-[22px] bg-[#f1e9dd] py-6">
              <IPhoneScreen
                screen={iPhoneScreens.calendar}
                className="w-[62%] max-w-[240px]"
                priority
              />
            </div>
          ) : (
            <div className="relative mx-auto mt-10 max-w-5xl md:mt-14">
              <Post0ScreenFrame
                shot={POST0_SHOTS.calendar}
                sizes="(min-width: 1100px) 1000px, 100vw"
              />
              {appLive && (
                <IPhoneScreen
                  screen={iPhoneScreens.calendar}
                  className="absolute -bottom-10 -right-6 hidden w-[19%] max-w-[228px] lg:block xl:-right-16"
                />
              )}
            </div>
          )}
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
                <p className="text-sm font-semibold text-[#625f58]">
                  {feature.label}
                </p>
                <h2 className="mt-3 text-3xl font-bold leading-tight tracking-[-0.01em] md:text-[2.5rem]">
                  {feature.title}
                </h2>
                <p className="mt-4 max-w-md leading-7 text-[#625f58] md:text-lg md:leading-8">
                  {feature.detail}
                </p>
              </div>
              <Post0ScreenFrame
                shot={feature}
                sizes="(min-width: 768px) 560px, 100vw"
              />
            </article>
          ))}
        </div>
      </section>

      {appLive && (
        <section id="iphone" className="px-6 pt-20 md:px-12 md:pt-28">
          <div className="mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] md:gap-14">
            <div>
              <p className="text-sm font-semibold text-[#625f58]">
                Post0 for iPhone
              </p>
              <h2 className="mt-3 text-3xl font-bold leading-tight tracking-[-0.01em] md:text-[2.5rem]">
                Post and schedule videos from your iPhone
              </h2>
              <p className="mt-4 max-w-md leading-7 text-[#625f58] md:text-lg md:leading-8">
                Post0 for iPhone posts and schedules videos straight from your
                Photos. The app is free to download and needs iOS 17 or later.
                It uses the same account as the web, so everything you schedule
                shows up in both.
              </p>
              <ul className="mt-6 space-y-3 leading-6">
                {iPhonePoints.map((point) => (
                  <li key={point.title} className="flex gap-3">
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                      className="mt-[2px] shrink-0"
                    >
                      <path
                        d="M3.5 8.5 6.5 11.5 12.5 4.5"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span>
                      <span className="font-semibold">{point.title}</span>{' '}
                      <span className="text-[#625f58]">{point.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex flex-wrap items-center gap-6">
                {showBadge && (
                  <Post0AppStoreBadge placement="home_iphone" height={52} />
                )}
                {/* A scan skips the site, so the code has its own campaign. */}
                <div className="hidden items-center gap-3 rounded-[16px] border border-[#e5dfd5] bg-white py-2 pl-2 pr-4 md:flex">
                  <Image
                    src="/post0/iphone/app-store-qr.svg"
                    alt="QR code that opens Post0 on the App Store"
                    width={72}
                    height={72}
                    className="h-[72px] w-[72px]"
                  />
                  <span className="text-sm leading-5 text-[#625f58]">
                    Scan with your
                    <br />
                    iPhone camera
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-center gap-3 rounded-[22px] bg-[#f1e9dd] px-4 py-12 sm:gap-4 md:py-16">
              {[
                iPhoneScreens.compose,
                iPhoneScreens.calendar,
                iPhoneScreens.results,
              ].map((screen, index) => (
                <IPhoneScreen
                  key={screen.src}
                  screen={screen}
                  className={`w-[30%] max-w-[200px] ${
                    index === 1 ? '-mt-10 md:-mt-16' : 'mt-10 md:mt-16'
                  }`}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      <section id="ai-assistants" className="px-6 pt-20 md:px-12 md:pt-28">
        <div className="mx-auto grid max-w-6xl justify-items-center gap-8 rounded-[22px] border border-[#e5dfd5] bg-white p-7 text-center sm:p-10 md:grid-cols-[auto_1fr_auto] md:items-center md:justify-items-start md:gap-12 md:text-left">
          <Post0AssistantLogos />
          <div>
            <p className="text-sm font-semibold text-[#625f58]">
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
          </div>
          <Link href="/mcp" className={post0PrimaryButton}>
            Connect Post0
          </Link>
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
            from each company&apos;s own pricing page and show the lowest
            advertised plan.
          </p>
          <PriceCompare />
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
              <details key={item.question} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                  <h3>{item.question}</h3>
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    aria-hidden="true"
                    strokeLinejoin="round"
                    className="shrink-0 text-[#78716c] transition-transform duration-200 group-open:rotate-180"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </summary>
                <p className="mt-2 pr-8 leading-7 text-[#625f58]">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section id="developers" className="px-6 pb-16 md:px-12 md:pb-20">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 rounded-[20px] border border-dashed border-[#cfc8bb] p-6 md:flex-row md:items-center md:justify-between md:p-8">
          <div>
            <h2 className="text-xl font-bold">Building something? Post0 has an API.</h2>
            <p className="mt-2 max-w-xl leading-7 text-[#625f58]">
              Schedule and publish from your own code with a REST API, a command
              line tool or an n8n workflow. The code is open source.
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            {developerLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="font-semibold text-[#151515] underline underline-offset-4"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="px-4 pb-16 md:px-12 md:pb-24">
        <div className="mx-auto flex max-w-6xl flex-col items-center rounded-[28px] bg-[#f1e9dd] px-6 py-16 text-center md:py-20">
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
          <p className="mt-4 max-w-md text-lg leading-7 text-[#625f58]">
            Connect your channels and post your next {POST0_FREE.videosPerMonth}{' '}
            videos for free.
          </p>
          <Link
            href={ctaHref}
            className={`${post0PrimaryButton} mt-8`}
          >
            {ctaLabel}
          </Link>
          {!account && (
            <p className="mt-4 text-sm text-[#625f58]">{signupTerms}</p>
          )}
        </div>
      </section>

      <Post0SiteFooter />
    </main>
  );
}
