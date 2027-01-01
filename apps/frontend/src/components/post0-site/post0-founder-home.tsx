import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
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
  POST0_IPHONE_SCREENS,
  POST0_SHOTS,
  Post0ScreenFrame,
} from '@post0/frontend/components/post0-site/post0-screens';
import {
  POST0_FREE,
  POST0_LIMITS,
  POST0_SITE,
  type Post0Faq,
} from '@post0/frontend/components/post0-site/post0-site.config';
import {
  post0FaqPageSchema,
  post0Graph,
  post0OrganizationSchema,
  post0SoftwareSchema,
  post0WebsiteSchema,
} from '@post0/frontend/components/post0-site/post0-site.schema';
import { Post0AssistantLogos } from '@post0/frontend/components/post0-site/post0-mcp-setup';
import { seoOpenToAll } from '@post0/nestjs-libraries/database/prisma/seo/seo.orgs';
import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';

// The home page for solo founders, shown instead of the usual one while
// POST0_FOUNDER_HOME_ENABLED is on (src/app/(app)/page.tsx). A section about a
// feature shows only while customers can use that feature.
const liveFeatures = () => ({
  listening: process.env.POST0_LISTENING_ENABLED === 'true',
  create: process.env.POST0_CREATE_ENABLED === 'true',
  tools: process.env.POST0_TOOLS_ENABLED === 'true',
  seo: seoOpenToAll(),
});

const wrap = 'mx-auto max-w-6xl';
const section = 'px-6 py-16 md:px-12 md:py-24';
const heading =
  'text-balance text-3xl font-bold leading-[1.08] tracking-[-0.03em] md:text-5xl';
const lead = 'text-lg leading-8 text-post0-muted';
const card = 'rounded-[20px] border border-post0-line bg-white p-5';

const sampleQuestions = [
  {
    site: 'Reddit',
    question: 'How do you remember which free trials to cancel?',
    idea: 'Show the three trials you forgot',
  },
  {
    site: 'Quora',
    question: 'What is the easiest way to see all my subscriptions?',
    idea: 'Find every subscription in one minute',
  },
  {
    site: 'Reddit',
    question: 'Got charged for an app I used once. Is that normal?',
    idea: 'The charge nobody notices',
  },
];

// Five of the formats on the Create page, in its colours (FORMAT_LOOKS).
const videoFormats = [
  {
    line: 'Stop doing this by hand',
    name: 'Hook and app recording',
    detail: 'A strong first line, then your app',
    colour: '#e8b04a',
  },
  {
    line: 'Before: 40 open tabs',
    name: 'Before and after',
    detail: 'Life without your app, then with it',
    colour: '#9cc4e4',
  },
  {
    line: '3 ways to save an hour',
    name: 'Three tips',
    detail: 'Slides people save for later',
    colour: '#e8a196',
  },
  {
    line: 'One link in, one plan out',
    name: 'One feature',
    detail: 'Show a single thing it does well',
    colour: '#93c07c',
  },
  {
    line: 'Does it work with...?',
    name: 'Reply to a comment',
    detail: 'Answer a question with your app',
    colour: '#b7a3de',
  },
];

const publishFacts = [
  {
    title: 'Checked before it goes out',
    detail:
      'YouTube wants a title and TikTok asks who can watch. Post0 tells you what is missing.',
  },
  {
    title: 'Planned around your work',
    detail:
      'Schedule a week of videos in one sitting, then go back to building.',
  },
  {
    title: 'A clear result per channel',
    detail: 'If one platform fails, you see why and retry only that one.',
  },
];

const sampleAnswers = [
  {
    question: 'Does AI recommend you?',
    answer: 'Not yet',
    next: 'Next: make a video that compares you with the app it names',
    className: 'text-[#ffb3b0]',
  },
  {
    question: 'Does Google show you?',
    answer: 'Only on page 2',
    next: 'Next: write about the search you are closest to winning',
    className: 'text-[#ffd58a]',
  },
  {
    question: 'Is your website healthy?',
    answer: 'Yes, 90 of 100',
    next: 'Next: add a description to the pages that miss one',
    className: 'text-[#8fe3bd]',
  },
];

const sampleViews = [
  {
    label: 'Show the trials you forgot: repeat',
    views: 3900,
    className: 'bg-post0-score-good',
  },
  {
    label: 'How to cancel in one tap: new first line',
    views: 1800,
    className: 'bg-post0-score-fair',
  },
  {
    label: 'Version 1.2 is out: stop',
    views: 800,
    className: 'bg-post0-score-poor',
  },
];
const mostViews = Math.max(...sampleViews.map((item) => item.views));

const postedTo = [
  { identifier: 'tiktok', name: 'TikTok' },
  { identifier: 'instagram', name: 'Instagram' },
  { identifier: 'youtube', name: 'YouTube' },
];

const noAudience: Post0Faq = {
  question: 'I have no audience yet. Is it too early?',
  answer: `You can start on the free plan with ${POST0_FREE.videosPerMonth} videos a month. Post0 can’t promise views or customers. It makes it easier to keep posting.`,
};

// Replaces the "No" on /faq while the video maker is open.
const aiVideos: Post0Faq = {
  question: 'Does Post0 generate AI videos?',
  answer:
    'Post0 can turn a recording of your app into a short video, with an opening line and captions written by AI that you can change. Some formats also use pictures drawn with AI. Nothing is posted until you choose to post it. Post0 does not use Google APIs to create, alter or distribute AI-generated content, including AI-generated non-consensual intimate imagery (NCII). Our Terms forbid posting intimate or sexual imagery of anyone without their consent, and we close accounts that do.',
};

const SectionHead = ({ title, detail }: { title: string; detail: string }) => (
  <div className="mb-10 grid gap-4 md:mb-12 md:grid-cols-[1.1fr_1fr] md:items-end md:gap-14">
    <h2 className={heading}>{title}</h2>
    <p className={lead}>{detail}</p>
  </div>
);

const SampleVideo = () => (
  <div
    role="img"
    aria-label="Example video for a subscription app, with the opening line: Still paying for a free trial?"
    className="order-first mx-auto flex aspect-[9/16] w-full max-w-[270px] md:col-span-2 lg:col-span-1 flex-col items-center overflow-hidden rounded-[30px] border-[7px] border-post0-ink bg-[#e8b04a] px-4 pt-8 text-center lg:order-none lg:max-w-none"
  >
    <p className="text-2xl font-bold leading-[1.45] tracking-[-0.02em]">
      <span className="rounded-[8px] bg-post0-ink box-decoration-clone px-2 py-1 text-white">
        Still paying for a “free” trial?
      </span>
    </p>
    <div className="mt-auto w-[88%] rounded-t-[22px] bg-white px-4 pb-6 pt-4 text-left text-sm">
      <p className="text-post0-muted">Ending this week</p>
      <p className="text-2xl font-bold tracking-[-0.03em]">3 trials</p>
      {[
        ['Music', 'Tue'],
        ['Design tool', 'Thu'],
        ['TV', 'Sat'],
      ].map(([name, day]) => (
        <p
          key={name}
          className="mt-2 flex justify-between border-t border-post0-line pt-2"
        >
          {name} <span className="font-semibold">{day}</span>
        </p>
      ))}
    </div>
  </div>
);

export const Post0FounderHome = ({
  ctaHref,
  ctaLabel,
  signedIn,
  onIPhone,
  showBadge,
  platforms,
  questions,
  pricing,
}: {
  ctaHref: string;
  ctaLabel: string;
  signedIn: boolean;
  onIPhone: boolean;
  showBadge: boolean;
  platforms: string[];
  questions: Post0Faq[];
  pricing: ReactNode;
}) => {
  const live = liveFeatures();
  const homeQuestions = [
    questions[0],
    noAudience,
    ...questions
      .slice(1)
      .map((item) =>
        live.create && item.question === aiVideos.question ? aiVideos : item
      ),
  ];
  // What Post0 does today, in the order of the sections below.
  const steps = [
    ...(live.listening ? ['finds what people ask about'] : []),
    ...(live.create ? ['helps you make the video'] : []),
    `posts it to ${platforms.length} platforms`,
    ...(live.seo ? ['shows if Google and ChatGPT know your app'] : []),
  ];
  const summary =
    steps.length > 1
      ? `Post0 ${steps.slice(0, -1).join(', ')} and ${steps[steps.length - 1]}.`
      : `Post0 puts your product videos on TikTok, Instagram, YouTube and ${
          platforms.length - 3
        } more platforms, now or at the time you pick.`;

  return (
    <main className="min-h-screen bg-post0-canvas text-post0-ink">
      <Post0JsonLd
        data={post0Graph(
          post0OrganizationSchema,
          post0WebsiteSchema,
          post0SoftwareSchema,
          post0FaqPageSchema(homeQuestions)
        )}
      />
      <Post0SiteHeader />

      <section className="px-6 pb-10 pt-6 md:px-12 md:pb-14 md:pt-12">
        <div
          className={`${wrap} grid gap-7 lg:grid-cols-[1.5fr_1fr] lg:items-end lg:gap-12`}
        >
          <h1 className="text-[2.75rem] font-bold leading-none tracking-[-0.045em] md:text-[4.25rem] lg:text-[5.25rem]">
            <span className="block">You built it.</span>{' '}
            <span className="block">Now get customers.</span>
          </h1>
          <div>
            {/* a marketing tool needs more than posting to be true */}
            {steps.length > 1 && (
              <p className="mb-2 text-lg font-bold md:text-xl">
                The AI marketing tool for solo founders
              </p>
            )}
            <p className="text-lg leading-8 md:text-xl">{summary}</p>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              {onIPhone && (
                <Post0AppStoreBadge placement="home_hero_iphone" height={54} />
              )}
              <Link
                href={ctaHref}
                className={onIPhone ? post0SecondaryButton : post0PrimaryButton}
              >
                {onIPhone && !signedIn
                  ? 'Or try Post0 free on the web'
                  : ctaLabel}
              </Link>
              {showBadge && !onIPhone && (
                <Post0AppStoreBadge placement="home_hero" height={46} />
              )}
            </div>
            {!signedIn && (
              <p className="mt-4 text-sm text-post0-muted">
                Free for {POST0_FREE.videosPerMonth} videos a month. No card
                needed.
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="bg-post0-accent px-6 pb-5 pt-8 md:px-12 md:pt-12">
        <div
          className={`${wrap} grid gap-4 md:grid-cols-2 md:items-start lg:grid-cols-[1fr_minmax(220px,290px)_1fr] lg:items-center lg:gap-8`}
        >
          <div className="grid gap-4">
            {live.listening && (
              <div className={card}>
                <p className="text-sm text-post0-muted">
                  Someone asks on Reddit
                </p>
                <p className="mt-1 text-xl font-bold leading-tight tracking-[-0.02em] lg:text-2xl">
                  “{sampleQuestions[0].question}”
                </p>
              </div>
            )}
            <div className={card}>
              <p className="text-sm text-post0-muted">You post once</p>
              <p className="mt-1 text-xl font-bold lg:text-2xl">demo.mp4</p>
              <p className="mt-1 text-sm leading-6 text-post0-muted">
                One caption, then a check of what each platform needs
              </p>
            </div>
          </div>
          <SampleVideo />
          <div className="grid gap-4">
            <div className={card}>
              <p className="text-sm text-post0-muted">It goes out everywhere</p>
              <ul className="mt-2 divide-y divide-post0-line">
                {postedTo.map((item) => (
                  <li
                    key={item.identifier}
                    className="flex items-center gap-3 py-2.5 text-[15px] font-semibold"
                  >
                    <PlatformIcon identifier={item.identifier} size={29} />
                    {item.name}
                    <span className="ml-auto text-post0-green-ink">Posted</span>
                  </li>
                ))}
              </ul>
            </div>
            {live.seo && (
              <div className={card}>
                <p className="text-sm text-post0-muted">
                  Does AI recommend you?
                </p>
                <p className="mt-1 text-xl font-bold leading-tight text-post0-amber-ink lg:text-2xl">
                  Sometimes, 1 of 6 answers
                </p>
              </div>
            )}
          </div>
        </div>
        <p className="mt-6 text-center text-sm text-white">
          Example app with sample numbers
        </p>
      </section>

      {live.listening && (
        <section id="questions" className={section}>
          <div className={wrap}>
            <SectionHead
              title="Start with a question people already ask"
              detail="Tell Post0 who your app is for and what they might ask. Once a day it looks through Reddit and Quora for people asking, and turns the best questions into video ideas. Included in Pro."
            />
            <div className="grid gap-4 md:grid-cols-3">
              {sampleQuestions.map((item) => (
                <article key={item.idea} className={`${card} flex flex-col`}>
                  <p className="text-sm text-post0-muted">
                    A question on {item.site}
                  </p>
                  <p className="mb-4 mt-2 leading-7">“{item.question}”</p>
                  <h3 className="mt-auto border-t border-post0-line pt-4 text-xl font-bold leading-tight tracking-[-0.02em]">
                    {item.idea}
                  </h3>
                </article>
              ))}
            </div>
            <p className="mt-4 text-sm text-post0-muted">Sample questions</p>
          </div>
        </section>
      )}

      {live.create && (
        <section
          id="create"
          className={`${section} ${live.listening ? '!pt-0' : ''}`}
        >
          <div className={wrap}>
            <SectionHead
              title="Record your screen. Get a video."
              detail="Pick a format and add a recording of your app. Post0 drafts the opening line and the captions. You change any word before the video is made. Three tips makes slides, with no recording."
            />
            <ul
              tabIndex={0}
              aria-label="Video formats"
              className="-mx-6 flex snap-x snap-mandatory scroll-px-6 gap-4 overflow-x-auto px-6 pb-2 md:mx-0 md:px-0 lg:grid lg:grid-cols-5 lg:overflow-visible"
            >
              {videoFormats.map((format) => (
                <li
                  key={format.name}
                  className="w-[190px] shrink-0 snap-start lg:w-auto"
                >
                  <div
                    className="flex aspect-[3/4] flex-col overflow-hidden rounded-[20px] p-4"
                    style={{ backgroundColor: format.colour }}
                  >
                    <p className="text-[22px] font-bold leading-[1.12] tracking-[-0.025em]">
                      {format.line}
                    </p>
                    <span
                      aria-hidden="true"
                      className="mx-auto -mb-10 mt-auto h-1/2 w-2/3 rounded-[20px] border-[5px] border-post0-ink bg-white"
                    />
                  </div>
                  <h3 className="mt-3 font-semibold leading-6">
                    {format.name}
                  </h3>
                  <p className="text-sm leading-6 text-post0-muted">
                    {format.detail}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section
        id="features"
        className={`${section} ${live.listening || live.create ? '!pt-0' : ''}`}
      >
        <div className={wrap}>
          <SectionHead
            title={`Post it to ${platforms.length} platforms in one go`}
            detail={`Upload the video once, write the caption and tick your accounts. One video can go to ${POST0_LIMITS.destinationsPerBatch} accounts at the same time. Photos work too, except on YouTube.`}
          />
          <Post0ScreenFrame
            shot={POST0_SHOTS.postTo}
            sizes="(min-width: 1200px) 1100px, 100vw"
          />
          <div className="mt-6 flex flex-wrap items-center gap-2 sm:gap-3">
            {platforms.map((identifier) => (
              <PlatformIcon
                key={identifier}
                identifier={identifier}
                size={32}
              />
            ))}
          </div>
          <div className="mt-8 grid gap-7 md:grid-cols-3">
            {publishFacts.map((fact) => (
              <div key={fact.title}>
                <h3 className="text-lg font-bold">{fact.title}</h3>
                <p className="mt-1 leading-7 text-post0-muted">{fact.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {live.seo && (
        <section id="seo" className={`${section} bg-post0-ink text-white`}>
          <div className={wrap}>
            <div className="mb-10 grid gap-4 md:mb-12 md:grid-cols-[1.1fr_1fr] md:items-end md:gap-14">
              <h2 className={heading}>
                See if Google and ChatGPT know your app
              </h2>
              <p className="text-lg leading-8 text-white/80">
                Type your website. Post0 asks AI the questions your buyers ask,
                checks where you are on Google, and gives you a next step for
                each answer.
              </p>
            </div>
            <ul className="divide-y divide-white/20 border-y border-white/20">
              {sampleAnswers.map((item) => (
                <li
                  key={item.question}
                  className="grid gap-1 py-6 md:grid-cols-[1fr_1.1fr_1.2fr] md:items-baseline md:gap-8"
                >
                  <span>{item.question}</span>
                  <span
                    className={`text-3xl font-bold leading-tight tracking-[-0.03em] md:text-4xl ${item.className}`}
                  >
                    {item.answer}
                  </span>
                  <span className="text-white/80">{item.next}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-white/80">Sample answers</p>
          </div>
        </section>
      )}

      {live.tools && (
        <section id="learn" className={section}>
          <div
            className={`${wrap} grid gap-10 md:grid-cols-[1fr_1.2fr] md:items-center md:gap-16`}
          >
            <div>
              <h2 className={heading}>Make more of what worked</h2>
              <p className={`${lead} mt-5`}>
                Once you have 10 posts, Post0 compares their real views and
                marks which ones to repeat, which need a new first line and
                which to stop.
              </p>
            </div>
            <div>
              <ul className="space-y-6">
                {sampleViews.map((item) => (
                  <li key={item.label}>
                    <p className="mb-2 flex justify-between gap-3 font-semibold">
                      {item.label}
                      <span className="font-normal text-post0-muted">
                        {item.views.toLocaleString('en-US')}
                      </span>
                    </p>
                    <div
                      className={`h-5 rounded-[6px] ${item.className}`}
                      style={{ width: `${(item.views / mostViews) * 100}%` }}
                    />
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-post0-muted">
                Sample posts and views
              </p>
            </div>
          </div>
        </section>
      )}

      <section id="ai-assistants" className={`${section} bg-[#f1e9dd]`}>
        <div
          className={`${wrap} grid gap-10 md:grid-cols-2 md:items-center md:gap-16`}
        >
          <div>
            <h2 className={heading}>Or stay in your editor and ask</h2>
            <p className={`${lead} mt-5`}>
              Connect Post0 to Claude, ChatGPT, Codex or Cursor with one URL.
              Then say what to post and when.
            </p>
            <Link href="/mcp" className={`${post0PrimaryButton} mt-7`}>
              Connect Post0
            </Link>
          </div>
          <div className="grid gap-4">
            <Post0AssistantLogos className="mb-2 justify-center" />
            <p className="max-w-[88%] justify-self-end rounded-[20px] bg-post0-ink px-5 py-4 leading-7 text-white">
              Post demo.mp4 to TikTok, Reels and Shorts tomorrow at 6 PM.
            </p>
            <p className="max-w-[88%] rounded-[20px] border border-post0-line bg-white px-5 py-4 leading-7">
              Scheduled on 3 channels for tomorrow, 6:00 PM. YouTube needed a
              title, so I used “Never pay for a free trial again”.
            </p>
          </div>
        </div>
      </section>

      {POST0_SITE.appStoreUrl && (
        <section id="iphone" className={section}>
          <div
            className={`${wrap} grid gap-10 md:grid-cols-2 md:items-center md:gap-16`}
          >
            <div>
              <h2 className={heading}>Post0 for iPhone</h2>
              <p className={`${lead} mt-5`}>
                Post and schedule videos straight from your Photos, and check
                your calendar on the go. It is the same account as the web. The
                app is free to download and needs iOS 17 or later.
              </p>
              {showBadge && (
                <Post0AppStoreBadge
                  placement="home_iphone"
                  height={52}
                  className="mt-7"
                />
              )}
            </div>
            <div className="grid grid-cols-3 gap-3 sm:gap-5">
              {Object.values(POST0_IPHONE_SCREENS).map((screen) => (
                <Image
                  key={screen.src}
                  src={screen.src}
                  alt={screen.alt}
                  width={612}
                  height={1291}
                  sizes="240px"
                  className="block h-auto w-full"
                />
              ))}
            </div>
          </div>
        </section>
      )}

      <section id="website-check" className={`${section} bg-[#f1e9dd]`}>
        <div
          className={`${wrap} grid gap-7 md:grid-cols-2 md:items-center md:gap-16`}
        >
          <div>
            <h2 className={heading}>Can AI read your website?</h2>
            <p className={`${lead} mt-5`}>
              Find out before you sign up. The check is free.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/tools/ai-readiness-checker"
              className={post0PrimaryButton}
            >
              Check my website
            </Link>
            <Link href="/tools" className={post0SecondaryButton}>
              See all free tools
            </Link>
          </div>
        </div>
      </section>

      <section className={section}>
        <div
          className={`${wrap} grid gap-7 md:grid-cols-[200px_1fr] md:items-center md:gap-12`}
        >
          <Image
            src={POST0_SITE.founder.photo}
            alt={POST0_SITE.founder.name}
            width={200}
            height={200}
            className="w-28 rounded-[28px] md:w-[200px]"
          />
          <div className="space-y-4 text-xl font-medium leading-8 tracking-[-0.015em] md:text-2xl md:leading-9">
            <p>
              I&apos;m {POST0_SITE.founder.name}. I build small apps on my own,
              and building is the easy part for me. Then I have to make videos,
              post them everywhere and guess what worked.
            </p>
            <p>
              I made Post0 to do that part for my own apps. When you write to{' '}
              <Post0EmailLink className="underline underline-offset-4" />,
              I&apos;m the one who answers.
            </p>
          </div>
        </div>
      </section>

      <section id="pricing" className={`${section} !pt-0`}>
        <div className={wrap}>
          <h2 className={`${heading} mb-10`}>
            Start free. Pay when you post more.
          </h2>
          {pricing}
        </div>
      </section>

      <section id="faq" className={`${section} !pt-0`}>
        <div className={wrap}>
          <h2 className={`${heading} mb-8`}>Questions from founders</h2>
          <div className="divide-y divide-post0-line border-y border-post0-line">
            {homeQuestions.map((item) => (
              <details key={item.question} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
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
                    className="shrink-0 text-post0-muted transition-transform duration-200 group-open:rotate-180"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </summary>
                <p className="mt-2 max-w-3xl pr-8 leading-7 text-post0-muted">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
          {/* Google's branding review needs the purpose and the privacy link
              visible on the home page. */}
          <section id="about" className="mt-8 leading-7 text-post0-muted">
            Post0 is a social media publishing and scheduling app. Read our{' '}
            <Link
              href="/privacy"
              className="font-semibold text-post0-ink underline underline-offset-4"
            >
              Privacy Policy
            </Link>
            .
          </section>
        </div>
      </section>

      <section className={`${section} bg-post0-accent text-white`}>
        <div className={wrap}>
          <h2 className={heading}>Your app is ready. Show it to someone today.</h2>
          <p className="mt-5 text-lg">
            Your first {POST0_FREE.videosPerMonth} videos each month are free.
          </p>
          <Link href={ctaHref} className={`${post0SecondaryButton} mt-7`}>
            {ctaLabel}
          </Link>
        </div>
      </section>

      <Post0SiteFooter />
    </main>
  );
};
