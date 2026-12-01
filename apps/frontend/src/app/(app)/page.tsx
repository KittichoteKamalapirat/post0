import Image from 'next/image';
import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Post0JsonLd,
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import {
  POST0_EXTRA_PLATFORMS,
  POST0_FAQ,
  POST0_SITE,
  joinWithAnd,
} from '@post0/frontend/components/post0-site/post0-site.config';
import {
  post0Graph,
  post0OrganizationSchema,
  post0PageMetadata,
  post0SoftwareSchema,
  post0WebsiteSchema,
} from '@post0/frontend/components/post0-site/post0-site.schema';

export const metadata: Metadata = post0PageMetadata({
  // TikTok review requires the homepage <title> to match the app name exactly.
  // Once review no longer needs it, switch to a keyword-led title.
  title: 'Post0',
  description: POST0_SITE.description,
  path: '/',
});

const channels = [
  {
    name: 'Instagram',
    detail: 'Plan reels, feed posts, captions, and publishing windows.',
    icon: '/post0/social/instagram.svg',
  },
  {
    name: 'TikTok',
    detail: 'Prepare short-form videos with channel-specific metadata.',
    icon: '/post0/social/tiktok.svg',
  },
  {
    name: 'YouTube',
    detail: 'Schedule videos and shorts from the same content calendar.',
    icon: '/post0/social/youtube.svg',
  },
  {
    name: 'Facebook Pages',
    detail: 'Publish videos and posts to the Facebook Pages you manage.',
    icon: '/post0/social/facebook.svg',
  },
  {
    name: 'Threads',
    detail: 'Share the same video with a caption sized for Threads.',
    icon: '/post0/social/threads.svg',
  },
];

const otherPlatforms = POST0_EXTRA_PLATFORMS.filter(
  (platform) => !channels.some((channel) => channel.name === platform)
);

const features = [
  {
    title: 'Plan content in one calendar',
    detail:
      'Organize drafts, media, captions, and publishing times before content goes live.',
  },
  {
    title: 'Customize each channel',
    detail:
      'Adapt one idea for Instagram, TikTok, and YouTube without losing track of the original plan.',
  },
  {
    title: 'Connect with official OAuth',
    detail:
      'Authorize connected social accounts through platform flows. Post0 does not ask for your social passwords.',
  },
  {
    title: 'Keep data controls visible',
    detail:
      'Privacy, terms, support, and data deletion information are available from the public website.',
  },
];

export default function Post0PublicHome() {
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

      <section className="relative px-6 pb-20 pt-12 md:px-12 md:pb-28 md:pt-16">
        <div className="absolute inset-x-0 top-0 h-80 bg-[linear-gradient(110deg,#fff7ed_0%,#f8fafc_42%,#ecfeff_100%)]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 md:grid-cols-[1.02fr_0.98fr]">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#ded8ce] bg-white px-3 py-2 text-sm font-medium text-[#5b554c] shadow-sm">
              <span className="h-2 w-2 rounded-full bg-[#18b66a]" />
              For solo creators posting short videos
            </div>
            <h1 className="max-w-3xl text-5xl font-bold leading-[1.02] text-[#151515] md:text-7xl">
              Post one video to TikTok, Reels and Shorts.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-[#625f58] md:text-xl">
              Pick your video once, review what each platform needs, and
              publish to TikTok, Instagram and YouTube now or at a time you
              choose. Post0 shows you the result on every channel, so you never
              upload the same clip three times.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/auth/login"
                className="inline-flex items-center justify-center rounded-[6px] bg-[#151515] px-6 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90"
              >
                Open Post0 app
              </Link>
              <Link
                href="/pricing"
                className="inline-flex items-center justify-center rounded-[6px] border border-[#d9d4ca] bg-white px-6 py-3 text-sm font-semibold text-[#151515] transition-colors hover:bg-[#f4f1ea]"
              >
                See pricing
              </Link>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[32rem]">
            <div className="absolute -right-3 top-8 h-full w-full rounded-[1.75rem] border border-[#e5dfd5] bg-[#f4f1ea]" />
            <div className="relative rounded-[1.75rem] border border-[#ded8ce] bg-white p-4 shadow-2xl shadow-[#83796b]/20">
              <div className="rounded-[1.25rem] border border-[#ece6db] bg-[#fbfaf7] p-4">
                <div className="flex items-center justify-between border-b border-[#e5dfd5] pb-4">
                  <div className="flex items-center gap-3">
                    <Image
                      src="/post0/logo.svg"
                      alt="Post0 logo"
                      width={36}
                      height={36}
                      className="h-9 w-9 rounded-[6px]"
                    />
                    <div>
                      <p className="font-semibold text-[#151515]">
                        Post0 calendar
                      </p>
                      <p className="text-sm text-[#78716c]">This week</p>
                    </div>
                  </div>
                  <div className="rounded-full bg-[#dcfce7] px-3 py-1 text-xs font-semibold text-[#166534]">
                    3 ready
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-7 gap-2 text-center text-xs font-medium text-[#78716c]">
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(
                    (day) => (
                      <div key={day}>{day}</div>
                    )
                  )}
                </div>
                <div className="mt-2 grid grid-cols-7 gap-2">
                  {Array.from({ length: 14 }).map((_, index) => (
                    <div
                      key={index}
                      className="flex aspect-square items-start justify-end rounded-[6px] border border-[#e5dfd5] bg-white p-1 text-[0.65rem] text-[#a8a29e]"
                    >
                      {index + 1}
                    </div>
                  ))}
                </div>

                <div className="mt-4 space-y-3">
                  {[
                    [
                      'TikTok',
                      'Product walkthrough',
                      'Today, 6:30 PM',
                      '/post0/social/tiktok.svg',
                    ],
                    [
                      'Instagram',
                      'Launch carousel',
                      'Thu, 9:00 AM',
                      '/post0/social/instagram.svg',
                    ],
                    [
                      'YouTube',
                      'Scheduling demo',
                      'Fri, 4:15 PM',
                      '/post0/social/youtube.svg',
                    ],
                  ].map(([channel, title, time, icon]) => (
                    <div
                      key={title}
                      className="flex items-center gap-3 rounded-[6px] border border-[#e5dfd5] bg-white p-3"
                    >
                      <Image
                        src={icon}
                        alt={`${channel} logo`}
                        width={24}
                        height={24}
                        className="h-6 w-auto max-w-9"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#151515]">
                          {title}
                        </p>
                        <p className="text-xs text-[#78716c]">{channel}</p>
                      </div>
                      <p className="text-right text-xs font-medium text-[#625f58]">
                        {time}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="channels"
        className="border-y border-[#e5dfd5] bg-white px-6 py-16 md:px-12"
      >
        <div className="mx-auto max-w-6xl">
          <p className="text-sm font-semibold uppercase text-[#78716c]">
            Supported channels
          </p>
          <h2 className="mt-3 max-w-2xl text-3xl font-bold leading-tight text-[#151515] md:text-5xl">
            Focused on the channels that matter for video-first creators.
          </h2>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {channels.map((channel) => (
              <article
                key={channel.name}
                className="rounded-[8px] border border-[#e5dfd5] bg-[#fbfaf7] p-6"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-[6px] bg-white shadow-sm ring-1 ring-[#e5dfd5]">
                  <Image
                    src={channel.icon}
                    alt={`${channel.name} logo`}
                    width={36}
                    height={36}
                    className="h-auto max-h-9 w-auto max-w-9"
                  />
                </div>
                <h3 className="mt-5 text-xl font-semibold text-[#151515]">
                  {channel.name}
                </h3>
                <p className="mt-3 leading-7 text-[#625f58]">
                  {channel.detail}
                </p>
              </article>
            ))}
          </div>
          <p className="mt-6 text-[#625f58]">
            The same video can also go to {joinWithAnd(otherPlatforms)}.
          </p>
        </div>
      </section>

      <section id="features" className="px-6 py-20 md:px-12 md:py-28">
        <div className="mx-auto max-w-6xl">
          <p className="text-sm font-semibold uppercase text-[#78716c]">
            Workflow
          </p>
          <h2 className="mt-3 max-w-2xl text-3xl font-bold leading-tight text-[#151515] md:text-5xl">
            Everything needed to plan, review, and publish.
          </h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature) => (
              <article
                key={feature.title}
                className="rounded-[8px] border border-[#e5dfd5] bg-white p-6 shadow-sm"
              >
                <h3 className="text-lg font-semibold leading-snug text-[#151515]">
                  {feature.title}
                </h3>
                <p className="mt-3 leading-7 text-[#625f58]">
                  {feature.detail}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#111111] px-6 py-20 text-white md:px-12 md:py-24">
        <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[0.9fr_1.1fr] md:items-center">
          <div>
            <p className="text-sm font-semibold uppercase text-[#a7f3d0]">
              How it works
            </p>
            <h2 className="mt-3 text-3xl font-bold leading-tight md:text-5xl">
              From one video to every channel in a few minutes.
            </h2>
            <p className="mt-5 leading-8 text-[#d6d3d1]">
              Connect your accounts once, then every new video takes the same
              four steps. You stay in control of the caption, the audience and
              the time it goes out.
            </p>
          </div>
          <div className="rounded-[8px] border border-white/15 bg-white/8 p-5">
            <div className="grid gap-3">
              {[
                ['1', 'Connect your accounts', 'Sign in to TikTok, Instagram and YouTube with their official login.'],
                ['2', 'Pick your video', 'Upload it once and write your caption.'],
                ['3', 'Check each channel', 'Choose who can see it and the settings each platform asks for.'],
                ['4', 'Post or schedule', 'Publish now or pick a time, then see the result on every channel.'],
              ].map(([step, title, detail]) => (
                <div
                  key={title}
                  className="grid grid-cols-[2.5rem_1fr] gap-4 rounded-[6px] bg-white p-4 text-[#151515]"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f4f1ea] text-sm font-bold">
                    {step}
                  </div>
                  <div>
                    <h3 className="font-semibold">{title}</h3>
                    <p className="mt-1 text-sm leading-6 text-[#625f58]">
                      {detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="px-6 py-20 md:px-12 md:py-24">
        <div className="mx-auto max-w-3xl">
          <p className="text-sm font-semibold uppercase text-[#78716c]">
            Questions
          </p>
          <h2 className="mt-3 text-3xl font-bold leading-tight text-[#151515] md:text-4xl">
            Common questions from creators
          </h2>
          <div className="mt-8 divide-y divide-[#e5dfd5] border-y border-[#e5dfd5]">
            {POST0_FAQ.slice(0, 4).map((item) => (
              <div key={item.question} className="py-5">
                <h3 className="font-semibold text-[#151515]">
                  {item.question}
                </h3>
                <p className="mt-2 leading-7 text-[#625f58]">{item.answer}</p>
              </div>
            ))}
          </div>
          <Link
            href="/faq"
            className="mt-6 inline-block text-sm font-semibold text-[#151515] underline underline-offset-4"
          >
            Read all questions
          </Link>
        </div>
      </section>

      <Post0SiteFooter />
    </main>
  );
}
