import {
  CAPTION_LIMITS_CHECKED_ON,
  SAFE_ZONES_CHECKED_ON,
  VIDEO_SPECS_CHECKED_ON,
} from '@post0/frontend/components/post0-site/post0-video-specs';

// Index of /tools pages. Each tool is its own page under
// src/app/(app)/tools/<slug>/page.tsx; list it here so the tools index, the
// sitemap, /llms.txt and the footer pick it up.

export type Post0Tool = {
  slug: string;
  title: string;
  // Short name for the footer.
  label: string;
  summary: string;
  updatedOn: string;
  // The variable that has to be 'true' before the page is served or listed
  switch?: string;
  // Said wherever the tools are called in-browser, about one that is not
  sends?: string;
};

// Update when the scheduler quiz in post0-comparisons.ts changes.
export const SCHEDULER_QUIZ_CHECKED_ON = '2026-12-23';

// Update when the image, LinkedIn or YouTube numbers in these tools change.
export const SOCIAL_TOOLS_CHECKED_ON = '2026-12-19';

// LinkedIn posts are plain text. The 3,000 limit is LinkedIn's; the "see
// more" fold is what LinkedIn shows today, not a published number.
export const LINKEDIN_POST_LIMIT = 3000;
export const LINKEDIN_FOLD = { desktop: 210, mobile: 140 };

// YouTube Studio rejects titles over 100 characters and titles with < or >.
// How much of a title shows depends on the screen; these cut-offs are what
// creators see today, not numbers YouTube publishes.
export const YOUTUBE_TITLE_LIMIT = 100;
export const YOUTUBE_TITLE_VIEWS = [
  { id: 'mobile', label: 'Phone (estimate)', visible: 50 },
  { id: 'desktop', label: 'Desktop search (estimate)', visible: 70 },
];

// YouTube allows 500 characters of tags in total. The Data API counts the
// commas between tags and two quote marks around a tag with a space, and
// YouTube Studio counts the same way.
export const YOUTUBE_TAGS_LIMIT = 500;

// Username (handle) rules for the handle generators, from each platform's
// help page. TikTok: 2 to 24 characters, letters, numbers, underscores and
// periods, no period at the end, changeable once every 30 days. YouTube:
// 3 to 30 characters, letters, numbers, underscores, hyphens and periods,
// no separator at the start or end (Latin script; other scripts differ).
export const TIKTOK_USERNAME_CHECKED_ON = '2026-12-21';
export const YOUTUBE_HANDLE_CHECKED_ON = '2026-12-21';

export type Post0HandleRules = {
  platform: string;
  min: number;
  max: number;
  // Allowed besides letters and numbers.
  separators: string;
  separatorsText: string;
  // Separators that may not start or end a handle.
  noEdge: string;
  profileUrl: string;
};

export const POST0_HANDLE_RULES: Record<
  'tiktok' | 'youtube',
  Post0HandleRules
> = {
  tiktok: {
    platform: 'TikTok',
    min: 2,
    max: 24,
    separators: '._',
    separatorsText: 'underscores and periods',
    noEdge: '.',
    profileUrl: 'https://www.tiktok.com/@',
  },
  youtube: {
    platform: 'YouTube',
    min: 3,
    max: 30,
    separators: '._-',
    separatorsText: 'underscores, hyphens and periods',
    noEdge: '._-',
    profileUrl: 'https://www.youtube.com/@',
  },
};

// Instagram stops the bio at 150 characters, line breaks and emoji included.
export const INSTAGRAM_BIO_LIMIT = 150;

// YouTube recommends 3840×2160 for video thumbnails (2160×3840 for Shorts),
// at least 640 px on the short side, JPG or PNG, under 50 MB on desktop.
export const YOUTUBE_THUMBNAIL_MAX_MB = 50;
export const YOUTUBE_THUMBNAIL_SIZES = [
  { id: 'hd', label: 'Video 1280×720', width: 1280, height: 720 },
  { id: '4k', label: 'Video 3840×2160 (4K)', width: 3840, height: 2160 },
  { id: 'shorts', label: 'Shorts 1080×1920', width: 1080, height: 1920 },
];

// Update when the crawler names or checks in site-check.service.ts change.
export const SITE_CHECK_CHECKED_ON = '2026-12-27';

// Update when the checks in ai-recommend.service.ts change.
export const AI_RECOMMEND_CHECKED_ON = '2026-12-27';

// Update when the posting windows below change.
export const POSTING_WINDOWS_CHECKED_ON = '2026-11-13';

export const POST0_TOOLS: Post0Tool[] = [
  {
    slug: 'video-spec-checker',
    title: 'Video spec checker',
    label: 'Video spec checker',
    summary:
      'Drop a video to see if it meets TikTok, Instagram Reels and YouTube Shorts limits for length, file size, shape and format.',
    updatedOn: VIDEO_SPECS_CHECKED_ON,
  },
  {
    slug: 'safe-zone-checker',
    title: 'Safe zone checker for TikTok, Reels and Shorts',
    label: 'Safe zone checker',
    summary:
      'See where captions and buttons cover your vertical video on each app, and download a free 1080×1920 safe zone overlay template.',
    updatedOn: SAFE_ZONES_CHECKED_ON,
  },
  {
    slug: 'caption-hashtag-generator',
    title: 'Caption and hashtag generator',
    label: 'Caption generator',
    summary:
      'Turn a topic into caption hooks and a short set of relevant hashtags, then check the caption against TikTok, Instagram and YouTube limits.',
    updatedOn: CAPTION_LIMITS_CHECKED_ON,
  },
  {
    slug: 'best-time-to-post',
    title: 'Best time to post on TikTok, Instagram and YouTube',
    label: 'Best time to post',
    summary:
      'Starting posting times for today in your own time zone, converted from your audience’s time zone, plus where each app shows your real best time.',
    updatedOn: POSTING_WINDOWS_CHECKED_ON,
  },
  {
    slug: 'instagram-grid-maker',
    title: 'Instagram grid maker',
    label: 'Instagram grid maker',
    summary:
      'Split one picture into 3, 6, 9 or 12 posts that line up on the new 3:4 Instagram profile grid, numbered in posting order.',
    updatedOn: SOCIAL_TOOLS_CHECKED_ON,
  },
  {
    slug: 'instagram-carousel-splitter',
    title: 'Instagram carousel splitter',
    label: 'Carousel splitter',
    summary:
      'Cut a wide picture into 2 to 10 slides for a seamless swipe-through Instagram carousel, in 4:5, 1:1 or 3:4.',
    updatedOn: SOCIAL_TOOLS_CHECKED_ON,
  },
  {
    slug: 'linkedin-text-formatter',
    title: 'LinkedIn text formatter',
    label: 'LinkedIn text formatter',
    summary:
      'Make bold and italic text and bullet points for LinkedIn posts, count characters, and preview where “see more” cuts your hook.',
    updatedOn: SOCIAL_TOOLS_CHECKED_ON,
  },
  {
    slug: 'youtube-title-checker',
    title: 'YouTube title checker',
    label: 'YouTube title checker',
    summary:
      'Check a YouTube title against the 100-character limit and see where phones and desktop search cut it off.',
    updatedOn: SOCIAL_TOOLS_CHECKED_ON,
  },
  {
    slug: 'youtube-tag-generator',
    title: 'YouTube tag generator',
    label: 'YouTube tag generator',
    summary:
      'Turn a topic into a short list of YouTube tags, keep the ones you want, and check them against the 500-character limit.',
    updatedOn: SOCIAL_TOOLS_CHECKED_ON,
  },
  {
    slug: 'instagram-bio-generator',
    title: 'Instagram bio generator',
    label: 'Instagram bio generator',
    summary:
      'Write five Instagram bio ideas from what you post and who it is for, each checked against the 150-character limit.',
    updatedOn: SOCIAL_TOOLS_CHECKED_ON,
  },
  {
    slug: 'youtube-thumbnail-resizer',
    title: 'YouTube thumbnail resizer',
    label: 'Thumbnail resizer',
    summary:
      'Resize any picture to a 1280×720, 4K or Shorts YouTube thumbnail, cropped or with a blurred background, in your browser.',
    updatedOn: SOCIAL_TOOLS_CHECKED_ON,
  },
  {
    slug: 'tiktok-username-generator',
    title: 'TikTok username generator',
    label: 'TikTok username generator',
    summary:
      'Turn your name and topic into TikTok username ideas that follow TikTok’s rules, and check any username before you try it.',
    updatedOn: TIKTOK_USERNAME_CHECKED_ON,
  },
  {
    slug: 'youtube-channel-name-generator',
    title: 'YouTube channel name generator',
    label: 'YouTube name generator',
    summary:
      'Turn your name and topic into YouTube channel names and @handles that follow YouTube’s handle rules, and check any handle.',
    updatedOn: YOUTUBE_HANDLE_CHECKED_ON,
  },
  {
    slug: 'ai-readiness-checker',
    title: 'AI readiness checker for websites',
    label: 'AI readiness checker',
    summary:
      'Enter a website to see if ChatGPT, Claude, Perplexity and Google AI can read it, what they find there and what to fix.',
    updatedOn: SITE_CHECK_CHECKED_ON,
  },
  {
    slug: 'does-chatgpt-recommend-you',
    title: 'Does ChatGPT recommend you?',
    label: 'ChatGPT recommendation check',
    summary:
      'Enter your website and one question a buyer would ask, and see if ChatGPT names you, who it names instead and which sites it read.',
    updatedOn: AI_RECOMMEND_CHECKED_ON,
    switch: 'POST0_AI_RECOMMEND_ENABLED',
    sends: 'your question to outside services',
  },
  {
    slug: 'social-media-scheduler-quiz',
    title: 'Which social media scheduler should I use?',
    label: 'Scheduler quiz',
    summary:
      'Answer a few questions about what you post and how many accounts you run, and get the scheduler that fits, with the reasons.',
    updatedOn: SCHEDULER_QUIZ_CHECKED_ON,
  },
];

// What visitors can reach today. Read on the server, at request time
export const post0LiveTools = () =>
  POST0_TOOLS.filter(
    (tool) => !tool.switch || process.env[tool.switch] === 'true'
  );

// Which of them send what is typed somewhere else, one sentence each
export const post0ToolsThatSend = () =>
  post0LiveTools()
    .flatMap((tool) =>
      tool.sends ? [` ${tool.title} sends ${tool.sends}.`] : []
    )
    .join('');

// Starting posting windows for the best time to post tool, in the audience's
// local time. TikTok, Instagram and YouTube do not publish best times, so
// these are a rule of thumb (when people usually check their phones: before
// work, at lunch and in the evening), the same for every platform. The tool
// tells creators to replace them with their own analytics.
export type Post0PostingWindow = {
  startHour: number;
  endHour: number;
  label: string;
};

export const POST0_POSTING_WINDOWS: {
  weekday: Post0PostingWindow[];
  weekend: Post0PostingWindow[];
} = {
  weekday: [
    { startHour: 7, endHour: 9, label: 'Before work and school' },
    { startHour: 12, endHour: 13, label: 'Lunch break' },
    { startHour: 19, endHour: 21, label: 'Evening' },
  ],
  weekend: [
    { startHour: 10, endHour: 12, label: 'Late morning' },
    { startHour: 19, endHour: 21, label: 'Evening' },
  ],
};

// "7 am–9 am, 12 pm–1 pm" for page text.
const postingHour = (value: number) =>
  value === 12 ? '12 pm' : value > 12 ? `${value - 12} pm` : `${value} am`;
export const post0PostingWindowsText = (list: Post0PostingWindow[]) =>
  list
    .map(
      (window) =>
        `${postingHour(window.startHour)}–${postingHour(window.endHour)}`
    )
    .join(', ');

// Per-platform best time to post pages under /tools/best-time-to-post/<slug>.
// They reuse the posting windows above (the platforms publish no best times),
// and add where each app shows the real answer for an account.
export type Post0BestTimePlatform = {
  slug: string;
  name: string;
  // Identifier for PlatformIcon.
  identifier: string;
  title: string;
  description: string;
  // Where the app shows when followers are online, step by step.
  where: string[];
  whereNote: string;
  tips: string[];
  faq: { question: string; answer: string }[];
  sources: { label: string; url: string }[];
};

// Update when the per-platform steps, tips or FAQ below change.
export const BEST_TIME_PLATFORMS_CHECKED_ON = '2026-12-19';

export const POST0_BEST_TIME_PLATFORMS: Post0BestTimePlatform[] = [
  {
    slug: 'instagram',
    name: 'Instagram',
    identifier: 'instagram',
    title: 'Best Time to Post on Instagram Today (Free Tool)',
    description:
      'See good times to post on Instagram today in your own time zone, then find your followers’ most active times in Insights. Free, no signup.',
    where: [
      'Switch to a professional (creator or business) account if you have not already. Personal accounts have no Insights.',
      'Open your profile and tap Professional dashboard, then Insights.',
      'Tap Total followers and scroll to Most active times.',
      'Switch between Hours and Days to see when your followers are online.',
    ],
    whereNote:
      'Instagram shows this once you have about 100 followers. Until then, use the times above.',
    tips: [
      'Post 30 to 60 minutes before your busiest hour in Most active times, so the Reel is ready when followers open the app.',
      'Reels keep reaching new people for days, so a good hook matters more than the minute you post.',
      'Stories disappear after 24 hours, so post them when your followers are awake, not overnight.',
      'Instagram lets you schedule posts and Reels in the app, so you do not need to be online at that time.',
    ],
    faq: [
      {
        question: 'What is the best time to post on Instagram today?',
        answer:
          'Use the next window in the tool above, in your followers’ time zone. Then check Most active times in Insights and switch to the hours it shows.',
      },
      {
        question: 'Is the best time different for Reels and feed posts?',
        answer:
          'Instagram does not publish different times for each. Reels are recommended to people who do not follow you, so timing matters less for them than for Stories.',
      },
      {
        question: 'Where do these times come from?',
        answer:
          'Instagram does not publish best posting times. These are a rule of thumb based on when people usually check their phones: before work, at lunch and in the evening. Treat them as a first test.',
      },
    ],
    sources: [
      {
        label: 'Instagram Help: schedule posts and Reels',
        url: 'https://help.instagram.com/iphone-app/439971288310029',
      },
    ],
  },
  {
    slug: 'tiktok',
    name: 'TikTok',
    identifier: 'tiktok',
    title: 'Best Time to Post on TikTok Today (Free Tool)',
    description:
      'See good times to post on TikTok today in your own time zone, then find when your followers are most active in TikTok Studio. Free, no signup.',
    where: [
      'Open your profile and tap the menu, then TikTok Studio.',
      'Tap Analytics, then the Followers tab.',
      'Scroll to Follower activity to see the hours and days your followers are most active.',
      'On a computer, open TikTok Studio in the browser and go to Analytics, then Followers.',
    ],
    whereNote:
      'Follower activity needs some followers and a few weeks of history. Until then, use the times above.',
    tips: [
      'Post an hour or so before your followers’ busiest hour, so the first viewers arrive soon after it goes live.',
      'Most views on TikTok come from the For You feed, not from followers, so the video’s first seconds matter more than the time.',
      'If your followers live in another country, use their time zone. The tool above converts it for you.',
      'Schedule the video in TikTok Studio on the web, or with a scheduler, so it goes live at that time without you.',
    ],
    faq: [
      {
        question: 'What is the best time to post on TikTok today?',
        answer:
          'Start with the next window in the tool above, in your followers’ time zone. Once Follower activity shows data, switch to the hours it shows.',
      },
      {
        question: 'Does posting time matter on TikTok?',
        answer:
          'A little. TikTok shows videos to people who do not follow you for days after posting, so a strong video beats a perfect time. Posting before your followers are online gives it a better start.',
      },
      {
        question: 'Where do these times come from?',
        answer:
          'TikTok does not publish best posting times. These are a rule of thumb based on when people usually check their phones: before work, at lunch and in the evening. Treat them as a first test.',
      },
    ],
    sources: [
      {
        label: 'TikTok Creator Academy: analytics',
        url: 'https://www.tiktok.com/creator-academy/en/article/tool-analytics-intro',
      },
    ],
  },
  {
    slug: 'youtube',
    name: 'YouTube',
    identifier: 'youtube',
    title: 'Best Time to Post on YouTube and Shorts Today (Free Tool)',
    description:
      'See good times to publish YouTube videos and Shorts today in your own time zone, then find when your viewers are on YouTube in Studio. Free, no signup.',
    where: [
      'Open YouTube Studio on a computer and click Analytics.',
      'Open the Audience tab.',
      'Find the “When your viewers are on YouTube” card. Darker squares are the hours most of your viewers are online.',
    ],
    whereNote:
      'The card needs enough views to show. Until then, use the times above.',
    tips: [
      'Publish an hour or two before the darkest squares, so the video is ready when viewers arrive.',
      'Long videos and Shorts are recommended for weeks, so the title, thumbnail and first seconds matter more than the hour.',
      'Schedule the video in YouTube Studio by setting it to Scheduled with a date and time.',
      'If you also post the same video as a Reel or TikTok, you can publish all three at once.',
    ],
    faq: [
      {
        question: 'What is the best time to post on YouTube today?',
        answer:
          'Start with the next window in the tool above, in your viewers’ time zone. Then switch to the hours in “When your viewers are on YouTube” in YouTube Studio.',
      },
      {
        question: 'Is the best time for Shorts the same as for videos?',
        answer:
          'YouTube does not publish different times. The Audience report covers your whole channel, so use it for both.',
      },
      {
        question: 'Where do these times come from?',
        answer:
          'YouTube does not publish best posting times. These are a rule of thumb based on when people usually check their phones: before work, at lunch and in the evening. Treat them as a first test.',
      },
    ],
    sources: [
      {
        label: 'YouTube Help: tips to learn what viewers are watching',
        url: 'https://support.google.com/youtube/answer/13616337',
      },
      {
        label: 'YouTube Help: schedule your video’s publish time',
        url: 'https://support.google.com/youtube/answer/1270709',
      },
    ],
  },
  {
    slug: 'facebook',
    name: 'Facebook',
    identifier: 'facebook',
    title: 'Best Time to Post on Facebook Today (Free Tool)',
    description:
      'See good times to post on Facebook today in your own time zone, then find your Page’s active times in Meta Business Suite. Free, no signup.',
    where: [
      'Open Meta Business Suite on a computer or in the app, with your Facebook Page selected.',
      'Start a new post and open the scheduling options.',
      'Pick Active times to see the hours Meta recommends for your followers, based on their recent activity.',
      'Note the slots it suggests across a few days, since one quiet week can shift them.',
    ],
    whereNote:
      'Menu names in Meta Business Suite change often. If you cannot find Active times, use the times above and compare reach after a few weeks.',
    tips: [
      'Post just before the busiest slot Meta suggests, so the post is ready when followers scroll.',
      'A clear first line and picture matter more than the exact minute you post.',
      'Reels on Facebook are recommended to people who do not follow you, so timing matters less for them.',
      'Schedule the post so it goes live at that time without you.',
    ],
    faq: [
      {
        question: 'What is the best time to post on Facebook today?',
        answer:
          'Use the next window in the tool above, in your followers’ time zone. Then check Active times in Meta Business Suite and switch to the hours it suggests.',
      },
      {
        question:
          'Can I post the same video to Facebook and Instagram at once?',
        answer:
          'Yes. Meta Business Suite can post to both, and Post0 can post one video to a Facebook Page, Instagram, TikTok and YouTube together.',
      },
      {
        question: 'Where do these times come from?',
        answer:
          'Facebook does not publish best posting times. These are a rule of thumb based on when people usually check their phones: before work, at lunch and in the evening. Treat them as a first test.',
      },
    ],
    sources: [
      {
        label: 'Meta Business Suite',
        url: 'https://business.facebook.com/',
      },
    ],
  },
];

export const findPost0BestTimePlatform = (slug: string) =>
  POST0_BEST_TIME_PLATFORMS.find((item) => item.slug === slug);
