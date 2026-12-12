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
  tagline: 'Post one video to TikTok, Reels and Shorts, now or later.',
  description:
    'Post0 helps solo creators publish one short video to TikTok, Instagram Reels and YouTube Shorts from one place. Post now or schedule, and see every result.',
  // Set to the public App Store URL once the iPhone app is live. While null,
  // pages show no App Store badge and never claim the app can be downloaded.
  appStoreUrl: null as string | null,
  // The founder note on the home page.
  founder: {
    name: 'Shane',
    photo: '/post0/shane.webp',
  },
  // Update when any fact on the pricing or FAQ page changes.
  factsCheckedOn: '2026-12-10',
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
] as const;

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
    price: '$19.99',
    priceValue: 19.99,
    period: 'month',
    note: 'For creators who post every week.',
  },
  {
    id: 'yearly',
    label: 'Yearly',
    price: '$149.99',
    priceValue: 149.99,
    period: 'year',
    note: 'About $12.50 a month, 37% less than paying monthly.',
  },
];

export type Post0Faq = { question: string; answer: string };

// "A, B and C"
export const joinWithAnd = (items: readonly string[]) =>
  items.join(', ').replace(/, ([^,]*)$/, ' and $1');

const core = joinWithAnd(POST0_CORE_PLATFORMS);
const extra = joinWithAnd(POST0_EXTRA_PLATFORMS);

export const POST0_FAQ: Post0Faq[] = [
  {
    question: 'What is Post0?',
    answer: `Post0 is a publishing app for solo creators. You pick one short video, review the settings each platform needs, and Post0 posts it to ${core} at once, now or at a time you choose.`,
  },
  {
    question: 'Can I post one video to TikTok, Instagram and YouTube at the same time?',
    answer: `Yes. That is what Post0 is built for. Choose the video once, add a caption, check the per-platform settings, and publish to up to ${POST0_LIMITS.destinationsPerBatch} destinations in one batch.`,
  },
  {
    question: 'Which platforms does Post0 support?',
    answer: `Post0 focuses on ${core}. You can also publish the same video to ${extra}.`,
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
  { path: '/guides', label: 'Guides' },
  { path: '/compare', label: 'Comparisons' },
  { path: '/cross-post', label: 'Cross-posting guides' },
  { path: '/blog', label: 'Blog' },
  { path: '/tools', label: 'Free tools' },
  { path: '/privacy', label: 'Privacy' },
  { path: '/terms', label: 'Terms' },
] as const;
