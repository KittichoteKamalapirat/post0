import {
  CUSTOMER_BRAND_NAME,
  CUSTOMER_BRAND_URL,
  CUSTOMER_CONTACT_EMAIL,
  CUSTOMER_LEGAL_LOCATION,
  CUSTOMER_LEGAL_NAME,
} from '@post0/helpers/configuration/brand.config';

// Single source of truth for facts shown on the public Post0 website, in
// JSON-LD and in /llms.txt. Search engines and AI assistants penalize or
// repeat contradictions, so change a fact here instead of retyping it on a
// page.

export const POST0_SITE = {
  name: CUSTOMER_BRAND_NAME,
  url: CUSTOMER_BRAND_URL,
  email: CUSTOMER_CONTACT_EMAIL,
  operator: CUSTOMER_LEGAL_NAME,
  operatorLocation: CUSTOMER_LEGAL_LOCATION,
  tagline: 'Publish across your social channels, now or later.',
  description:
    'Post0 helps creators upload videos and photos, choose social accounts, and publish now or schedule for later. Check the result for each channel in one place.',
  // Set to the public App Store URL once the iPhone app is live. While null,
  // pages show no App Store badge and never claim the app can be downloaded.
  appStoreUrl: 'https://apps.apple.com/us/app/post0/id6827444886' as string | null,
  // App Store Connect provider token (pt), shared by every app of the
  // developer account. App Store buttons add it with a campaign (ct) so App
  // Analytics > Sources > Campaigns counts downloads per site that sent them.
  appStoreProviderToken: '125566149',
  // Post0 is a modified Postiz, so the AGPL-3.0 requires offering every user
  // the source of the version that runs post0.ai. The footer, the sign-in
  // pages and the Terms link here.
  sourceUrl: 'https://github.com/KittichoteKamalapirat/post0',
  // The founder note on the home page.
  founder: {
    name: 'Shane',
    photo: '/post0/shane.webp',
  },
  // Update when any fact on the pricing or FAQ page changes.
  factsCheckedOn: '2026-12-14',
} as const;

export const POST0_CORE_PLATFORMS = [
  'TikTok',
  'Instagram Reels',
  'YouTube Shorts',
] as const;

export const POST0_EXTRA_PLATFORMS = [
  'Facebook Pages',
  'Threads',
  'LinkedIn',
  'X',
  'Pinterest',
] as const;

export const POST0_PLATFORM_SUMMARY = [
  ...POST0_CORE_PLATFORMS,
  ...POST0_EXTRA_PLATFORMS,
].join(', ');

export const POST0_LIMITS = {
  destinationsPerBatch: 10,
} as const;

// The free plan. Counted by publish date, whether posted now or scheduled.
export const POST0_FREE = {
  videosPerMonth: 5,
} as const;

export type Post0Plan = {
  id: 'monthly' | 'yearly';
  label: string;
  price: string;
  priceValue: number;
  period: string;
  note: string;
};

// US prices of Post0 Pro.
export const POST0_PRO_PLANS: Post0Plan[] = [
  {
    id: 'monthly',
    label: 'Monthly',
    price: '$14.99',
    priceValue: 14.99,
    period: 'month',
    note: 'For creators who post every week.',
  },
  {
    id: 'yearly',
    label: 'Yearly',
    price: '$99.99',
    priceValue: 99.99,
    period: 'year',
    note: 'About $8.33 a month, 44% less than paying monthly.',
  },
];

export type Post0Faq = { question: string; answer: string };

// "A, B and C"
export const joinWithAnd = (items: readonly string[]) =>
  items.join(', ').replace(/, ([^,]*)$/, ' and $1');

const sharedPlatforms = joinWithAnd([...POST0_CORE_PLATFORMS, ...POST0_EXTRA_PLATFORMS]);

export const POST0_FAQ: Post0Faq[] = [
  {
    question: 'What is Post0?',
    answer:
      'Post0 is a social media publishing and scheduling app. It uploads the photos and videos you choose to the social accounts you connect, right away or at the time you pick, and shows whether each post went out.',
  },
  {
    question: 'Can I post one video to TikTok, Instagram and YouTube at the same time?',
    answer: `Yes. That is what Post0 is built for. Choose the video once, add a caption, check the per-platform settings, and publish to up to ${POST0_LIMITS.destinationsPerBatch} destinations in one batch.`,
  },
  {
    question: 'Which platforms does Post0 support?',
    answer: `On the web and iPhone, you can publish to ${sharedPlatforms}. Choose a board when publishing image or video Pins.`,
  },
  {
    question: 'How does Post0 use Google and YouTube APIs?',
    answer:
      'When you connect YouTube, Post0 uses Google APIs only to identify that channel, upload the videos and thumbnails you select, and show your video statistics and channel analytics. You choose what to publish and when. Signing in with Google alone does not give Post0 access to your YouTube channel.',
  },
  {
    question: 'Does Post0 generate AI videos?',
    answer:
      'No. Post0 does not generate or edit images or videos with AI. You can ask an AI assistant to schedule or publish media you provide. Post0 does not use Google APIs to create, alter or distribute AI-generated content, including AI-generated non-consensual intimate imagery (NCII). Our Terms forbid posting intimate or sexual imagery of anyone without their consent, and we close accounts that do.',
  },
  {
    question: 'Can I connect several accounts on the same platform?',
    answer: `Yes. Connect as many accounts as you need, including several on the same platform, and choose which ones each post goes to. A single video batch goes to up to ${POST0_LIMITS.destinationsPerBatch} destinations, with each account used once.`,
  },
  {
    question: 'How much does Post0 cost?',
    answer: `Post0 is free for ${POST0_FREE.videosPerMonth} videos a month, with as many channels as you like, and saving drafts is always free. Post0 Pro removes the monthly limit for ${POST0_PRO_PLANS[0].price} a month or ${POST0_PRO_PLANS[1].price} a year (US prices).`,
  },
  {
    question: 'Can I schedule posts for later?',
    answer: `Yes, on both plans. Pick a time and Post0 publishes then. On the free plan a scheduled video counts toward the ${POST0_FREE.videosPerMonth} videos of the month it publishes in.`,
  },
  {
    question: 'Does Post0 need my social media passwords?',
    answer:
      'No. You connect each account through the platform’s official sign-in (OAuth). Post0 never sees or stores your passwords, and you can disconnect at any time.',
  },
  {
    question: 'How do I know whether a post worked?',
    answer:
      'Post0 shows the result for each destination separately, so you can see which platforms published and fix the one that did not without reposting everywhere.',
  },
  {
    question: 'Will cross-posting the same video hurt my reach?',
    answer:
      'Posting the same video natively on each platform is common and is not penalized as such. What hurts is a visible watermark from another app or settings that do not fit the platform. Post0 uploads your original file to each platform and lets you adjust the caption and settings per platform.',
  },
  {
    question: 'Can I use Post0 from ChatGPT or other AI assistants?',
    answer:
      'Yes. Connect Post0 to ChatGPT, Claude or any other MCP client, then ask in chat: upload a video, pick the channels, and post it now or schedule it. The setup takes one URL and a Post0 sign-in. Publishing and scheduling follow your plan.',
  },
  {
    question: 'Who runs Post0?',
    answer: `Post0 is operated by ${CUSTOMER_LEGAL_NAME} in ${CUSTOMER_LEGAL_LOCATION}. Contact ${CUSTOMER_CONTACT_EMAIL} for support or data requests.`,
  },
];

export const POST0_PUBLIC_PAGES = [
  { path: '/', label: 'Home' },
  { path: '/pricing', label: 'Pricing' },
  { path: '/faq', label: 'FAQ' },
  { path: '/mcp', label: 'MCP for AI assistants' },
  { path: '/developers', label: 'API, CLI and n8n for developers' },
  { path: '/guides', label: 'Guides' },
  { path: '/compare', label: 'Comparisons' },
  { path: '/cross-post', label: 'Cross-posting guides' },
  { path: '/schedule', label: 'Schedulers by platform' },
  { path: '/blog', label: 'Blog' },
  { path: '/tools', label: 'Free tools' },
  { path: '/privacy', label: 'Privacy' },
  { path: '/terms', label: 'Terms' },
] as const;
