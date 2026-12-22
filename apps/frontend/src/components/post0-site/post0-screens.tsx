import Image from 'next/image';

// Screenshots of the real app, captured from the demo workspace at 2x.
// `width` and `height` are the file's own pixel size.
export type Post0Screen = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

// Every screenshot has a tighter crop for phones, where the whole window would
// be too small to read.
export type Post0Shot = { screen: Post0Screen; phoneScreen: Post0Screen };

const calendarScreen: Post0Screen = {
  src: '/post0/screens/calendar.webp',
  alt: 'The Post0 calendar showing a week of scheduled and published videos',
  width: 2400,
  height: 1500,
};

export const POST0_SHOTS = {
  calendar: {
    screen: calendarScreen,
    phoneScreen: {
      src: '/post0/screens/calendar-grid.webp',
      alt: calendarScreen.alt,
      width: 1400,
      height: 1283,
    },
  },
  postTo: {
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
  checks: {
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
  results: {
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
} satisfies Record<string, Post0Shot>;

// A screenshot in a hairline app frame on a warm panel. Phones show the
// phone crop; the other image stays display:none, so lazy loading skips it.
export const Post0ScreenFrame = ({
  shot,
  sizes,
  caption,
  className,
}: {
  shot: Post0Shot;
  sizes: string;
  caption?: string;
  className?: string;
}) => (
  <figure
    className={`rounded-[22px] bg-[#f1e9dd] p-3 sm:p-6 ${className ?? ''}`}
  >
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
        {screen === calendarScreen && (
          <span
            aria-hidden="true"
            className="absolute left-[1.25%] top-[2.13333%] aspect-square w-[2%] bg-[#fbf9f5] bg-[url('/logo.svg')] bg-contain bg-no-repeat"
          />
        )}
      </div>
    ))}
    {caption && (
      <figcaption className="mt-3 px-1 text-sm text-[#625f58]">
        {caption}
      </figcaption>
    )}
  </figure>
);

const POST0_SHOT_CAPTIONS: Record<keyof typeof POST0_SHOTS, string> = {
  calendar: 'The Post0 calendar: every scheduled and published video by day.',
  postTo:
    'Pick the video once, then tick each account it goes to in the Post to list.',
  checks:
    'Before posting, Post0 marks the channel that still needs a setting, like TikTok privacy.',
  results:
    'Each channel reports back on its own. A failed one can be retried alone.',
};

const POST0_PAGE_SHOT: Record<string, keyof typeof POST0_SHOTS> = {
  '/blog/creator-publishing-workflow': 'calendar',
  '/blog/solo-creator-content-calendar': 'calendar',
  '/blog/post-to-multiple-instagram-accounts': 'postTo',
  '/blog/post-to-multiple-tiktok-accounts': 'postTo',
  '/blog/post-tiktok-without-watermark': 'postTo',
  '/blog/repurpose-tiktok-to-reels-and-shorts': 'postTo',
  '/blog/how-to-upload-youtube-shorts': 'checks',
};

// The app screenshot shown on a site page, by its path. Schedule and
// cross-post pages show the Post to list, compare pages the calendar, and
// how-to-schedule posts the per-channel checks.
export const post0PageShot = (path: string) => {
  const [section, slug = ''] = path.split('/').filter(Boolean);
  const key =
    POST0_PAGE_SHOT[path] ??
    (section === 'schedule' || section === 'cross-post'
      ? 'postTo'
      : section === 'compare'
      ? 'calendar'
      : section === 'blog' && slug.startsWith('how-to-schedule-')
      ? 'checks'
      : undefined);
  return key
    ? { shot: POST0_SHOTS[key], caption: POST0_SHOT_CAPTIONS[key] }
    : undefined;
};
