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
import { post0Art } from '@post0/frontend/components/post0-site/post0-art';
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
    title: 'Pick the video once and tick where it goes',
    detail: `Add your clip and caption, then choose accounts from the Post to list. One batch reaches up to ${POST0_LIMITS.destinationsPerBatch} destinations, and you can pick two accounts on the same platform.`,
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
    title: 'See what each platform still needs',
    detail:
      'YouTube wants a title. TikTok asks who can watch. Post0 marks the channel that is missing something, so you fix it before the video goes out.',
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
      'Every channel reports back on its own. When one fails, you see the reason on that channel and retry it without posting to the others again.',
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
    detail: 'Choose a channel and sign in with its official login.',
    art: post0Art('home/how-1-connect'),
  },
  {
    title: 'Pick your video',
    detail: 'Upload it once, write the caption and check each channel.',
    art: post0Art('home/how-2-pick'),
  },
  {
    title: 'Post now or schedule',
    detail:
      'Publish right away or pick a time, then see the result per channel.',
    art: post0Art('home/how-3-schedule'),
  },
];

// Real screens of Post0 for iPhone, cut from the App Store screenshots with
// the device frame Apple provides. Apple's guidelines: show them whole, never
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

// Shown next to the sign-up buttons. Pro is billed through the App Store or
// RevenueCat Web Billing, and both let people cancel any time.
const signupTerms = `Free for ${POST0_FREE.videosPerMonth} videos a month. No card needed. Cancel Pro anytime.`;

// The ChatGPT demo recorded for the ChatGPT app review (unlisted on YouTube).
const demoVideo = {
  id: 'HS2fJ6sqOrQ',
  title: 'Post0 demo: posting a video from ChatGPT',
  caption: 'Watch Post0 post a video from ChatGPT (2:40).',
};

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
          post0SoftwareSchema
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
              Post0 helps you publish photos and videos to your social accounts.
              Choose your channels and post now or schedule for later.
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
            <p className="mt-6 flex items-center justify-center gap-2 text-sm text-[#625f58]">
              <FounderAvatar size={28} />
              Built and supported by {POST0_SITE.founder.name}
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
              <ScreenFrame
                shot={heroShot}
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
              <ScreenFrame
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
                Post from your phone, right where the video is
              </h2>
              <p className="mt-4 max-w-md leading-7 text-[#625f58] md:text-lg md:leading-8">
                Pick a clip from Photos, write the caption and choose your
                channels. The app uses the same account as the web, so
                everything you schedule shows up in both.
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
              Post a video by asking in chat
            </h2>
            <p className="mt-4 max-w-xl leading-7 text-[#625f58] md:text-lg md:leading-8">
              Connect Post0 to ChatGPT, Claude, Codex, Cursor or any MCP client
              with one URL. Then drop in a video and say where it goes. Post0
              posts it now or at the time you ask for.
            </p>
          </div>
          <Link href="/mcp" className={post0PrimaryButton}>
            Connect Post0
          </Link>
          <figure className="w-full text-left md:col-span-3">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${demoVideo.id}`}
              title={demoVideo.title}
              loading="lazy"
              allowFullScreen
              allow="encrypted-media; picture-in-picture; fullscreen"
              referrerPolicy="strict-origin-when-cross-origin"
              className="aspect-video w-full rounded-[14px] border border-[#e5dfd5] bg-[#151515]"
            />
            <figcaption className="mt-3 text-sm text-[#625f58]">
              {demoVideo.caption}
            </figcaption>
          </figure>
        </div>
      </section>

      <section id="how-it-works" className="px-6 py-20 md:px-12 md:py-28">
        <div className="mx-auto max-w-6xl">
          <h2 className="max-w-2xl text-3xl font-bold leading-tight tracking-[-0.01em] md:text-[2.5rem]">
            Three steps for every new video
          </h2>
          <ol className="mt-10 grid gap-4 md:grid-cols-3">
            {steps.map((step, index) => (
              <li
                key={step.title}
                className="rounded-[14px] border border-[#e5dfd5] bg-white p-6"
              >
                {step.art && (
                  <Image
                    src={step.art.src}
                    alt={step.art.alt}
                    width={step.art.width}
                    height={step.art.height}
                    sizes="(min-width: 768px) 360px, 100vw"
                    className="mb-6 aspect-[4/3] w-full rounded-[10px] bg-[#f4f1ea] object-cover"
                  />
                )}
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
            {POST0_FREE.videosPerMonth} videos a month, free
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg leading-8 text-[#625f58]">
            Post now or schedule, to as many channels as you like. Pro removes
            the monthly limit.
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
            Connect your channels and post your next {POST0_FREE.videosPerMonth}{' '}
            videos for free.
          </p>
          <Link
            href={ctaHref}
            className={`${post0SecondaryButton} mt-8 border-transparent`}
          >
            {ctaLabel}
          </Link>
          {!account && (
            <p className="mt-4 text-sm text-post0-chevron">{signupTerms}</p>
          )}
        </div>
      </section>

      <Post0SiteFooter />
    </main>
  );
}
