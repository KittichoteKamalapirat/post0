import type { Post0Faq } from '@gitroom/frontend/components/post0-site/post0-site.config';

// Competitor facts for /compare pages. Every number here must come from the
// competitor's own pricing page, with the date it was checked. Be fair: list
// what they do better. Pages that only praise Post0 lose trust with readers
// and with AI answer engines.

export type Post0ComparisonRow = {
  label: string;
  post0: string;
  them: string;
};

export type Post0Comparison = {
  slug: string;
  name: string;
  checkedOn: string;
  pricingUrl: string;
  title: string;
  description: string;
  answer: string;
  rows: Post0ComparisonRow[];
  theyAreBetterFor: string[];
  post0IsBetterFor: string[];
  faq: Post0Faq[];
};

const post0Price = '$14.99/month or $99.99/year (Pro, in the iPhone app); first video batch free';

export const POST0_COMPARISONS: Post0Comparison[] = [
  {
    slug: 'post-bridge',
    name: 'Post Bridge',
    checkedOn: '2026-11-06',
    pricingUrl: 'https://www.post-bridge.com/pricing',
    title: 'Post0 vs Post Bridge (2026): Which Cross-Posting App Fits a Solo Creator?',
    description:
      'Post0 vs Post Bridge compared on price, accounts, platforms and workflow. Post Bridge is $39/month for 15 accounts; Post0 is built for one creator posting one video to TikTok, Reels and Shorts.',
    answer:
      'Pick Post Bridge if you run many accounts, need 10 platforms, or want a public API. Pick Post0 if you are one creator posting the same short video to your own TikTok, Instagram and YouTube and want to do it from your iPhone for less than half the price.',
    rows: [
      { label: 'Price', post0: post0Price, them: 'Marketer $39/month (15 accounts); Operator $99/month (99 accounts, then $1 each)' },
      { label: 'Free option', post0: 'First successful video batch free, unlimited drafts', them: '7-day free trial' },
      { label: 'Accounts', post0: 'Your own accounts, one per platform in each batch', them: '15 accounts on Marketer, several per platform allowed' },
      { label: 'Platforms', post0: 'TikTok, Instagram, YouTube, plus Facebook Pages, Threads, LinkedIn, X', them: 'X, Instagram, LinkedIn, Facebook, TikTok, YouTube, Bluesky, Threads, Pinterest, Google Business' },
      { label: 'Built around', post0: 'One short video to several platforms, from an iPhone', them: 'Scheduling text, image and video posts from a web dashboard' },
      { label: 'AI assistants', post0: 'MCP server for ChatGPT and other MCP clients', them: 'MCP server and public API included' },
    ],
    theyAreBetterFor: [
      'Running many accounts, including several on the same platform.',
      'Posting to Bluesky, Pinterest or Google Business Profile.',
      'Building your own automations on a public REST API.',
    ],
    post0IsBetterFor: [
      'A solo creator posting the same video to their own TikTok, Reels and Shorts.',
      'Publishing from an iPhone instead of a desktop dashboard.',
      'Paying $14.99 a month instead of $39 when you only have a few accounts.',
    ],
    faq: [
      {
        question: 'Is Post0 cheaper than Post Bridge?',
        answer:
          'Yes for a solo creator. Post0 Pro is $14.99 a month or $99.99 a year. Post Bridge starts at $39 a month for 15 accounts. If you need more than a handful of accounts, Post Bridge is the better value.',
      },
      {
        question: 'Can Post0 post to several TikTok accounts like Post Bridge?',
        answer:
          'No. Each Post0 batch goes to one account per platform. Post Bridge lets you spread 15 accounts across platforms, including several on one platform.',
      },
    ],
  },
  {
    slug: 'buffer',
    name: 'Buffer',
    checkedOn: '2026-11-06',
    pricingUrl: 'https://buffer.com/pricing',
    title: 'Post0 vs Buffer (2026): Video Cross-Posting vs Per-Channel Scheduling',
    description:
      'Post0 vs Buffer compared for creators posting short video. Buffer charges per channel and has a free plan for 3 channels; Post0 posts one video to TikTok, Reels and Shorts with platform settings checked.',
    answer:
      'Buffer is the better pick if you want a free plan, a web calendar for many kinds of posts, or team approvals. Post0 is the better pick if your main job is getting one short video onto TikTok, Instagram Reels and YouTube Shorts with each platform’s settings handled, from your phone.',
    rows: [
      { label: 'Price', post0: post0Price, them: 'Free for 3 channels; Essentials $5 per channel per month billed yearly ($60/year); Team $10 per channel per month billed yearly' },
      { label: 'Free option', post0: 'First successful video batch free, unlimited drafts', them: 'Free plan: 3 channels, 10 scheduled posts per channel; 14-day trial on paid plans' },
      { label: 'Pricing model', post0: 'Flat price for your accounts', them: 'Per channel' },
      { label: 'Platforms', post0: 'TikTok, Instagram, YouTube, plus Facebook Pages, Threads, LinkedIn, X', them: 'Instagram, Facebook, TikTok, LinkedIn, X, YouTube, Threads, Pinterest, Google Business Profile, Bluesky, Mastodon, Substack' },
      { label: 'Built around', post0: 'One short video to several platforms', them: 'A queue and calendar for all post types, plus analytics' },
      { label: 'Teams', post0: 'Solo creators', them: 'Team plan with approvals and access levels' },
    ],
    theyAreBetterFor: [
      'A free plan you can keep using with up to 3 channels.',
      'Teams that need approvals and access levels.',
      'Text and image posts, analytics and more platforms.',
    ],
    post0IsBetterFor: [
      'Posting one short video to TikTok, Reels and Shorts in one step.',
      'Per-platform video settings (like TikTok privacy and disclosure) checked before posting.',
      'A flat price instead of paying per channel.',
    ],
    faq: [
      {
        question: 'Is Buffer free?',
        answer:
          'Buffer has a free plan with 3 channels and 10 scheduled posts per channel. Post0’s free option is your first successful video batch.',
      },
      {
        question: 'How much does Buffer cost for TikTok, Instagram and YouTube?',
        answer:
          'Three channels on Buffer Essentials cost $15 a month billed yearly ($180 a year) at $5 per channel. Post0 Pro is $99.99 a year for your accounts.',
      },
    ],
  },
  {
    slug: 'repurpose-io',
    name: 'Repurpose.io',
    checkedOn: '2026-11-06',
    pricingUrl: 'https://repurpose.io/pricing/',
    title: 'Post0 vs Repurpose.io (2026): Manual Cross-Posting vs Auto-Repurposing',
    description:
      'Post0 vs Repurpose.io compared on price, automation and control. Repurpose.io starts at $35/month and reposts automatically from a source account; Post0 lets you post one video with per-platform settings for $14.99/month.',
    answer:
      'Repurpose.io is better if you want hands-free reposting: it watches one account and republishes to others automatically. Post0 is better if you want to choose each post, adjust the caption and settings per platform, and pay less than half the price.',
    rows: [
      { label: 'Price', post0: post0Price, them: 'Starter $35/month or $349/year; Pro $79/month; Agency $179/month' },
      { label: 'Free option', post0: 'First successful video batch free, unlimited drafts', them: '14-day trial or 10 published videos, no card needed' },
      { label: 'Accounts', post0: 'Your own accounts, one per platform in each batch', them: 'Starter: up to 3 accounts per network' },
      { label: 'How posting works', post0: 'You pick the video and review each platform before it posts', them: 'Automatic: new posts on a source account are republished to other networks' },
      { label: 'Video volume', post0: 'Unlimited batches on Pro', them: 'Starter: 5,000 published videos/month; Pro: unlimited' },
      { label: 'Platforms', post0: 'TikTok, Instagram, YouTube, plus Facebook Pages, Threads, LinkedIn, X', them: 'TikTok, Instagram Reels, Facebook, YouTube Shorts, Snapchat, Pinterest, X, LinkedIn and more' },
    ],
    theyAreBetterFor: [
      'Fully automatic reposting from one source account.',
      'High volume: thousands of videos a month across many accounts.',
      'Snapchat and other networks Post0 does not cover.',
    ],
    post0IsBetterFor: [
      'Choosing each post and adjusting it per platform before it goes out.',
      'Uploading your original file instead of re-sharing a downloaded copy.',
      'A lower price for one creator: $14.99 a month vs $35.',
    ],
    faq: [
      {
        question: 'Does Post0 automatically repost my TikToks?',
        answer:
          'No. Post0 publishes the video you choose to the platforms you choose, now or at a set time. If you want every TikTok to be reposted automatically, Repurpose.io is built for that.',
      },
      {
        question: 'Is there a cheaper alternative to Repurpose.io?',
        answer:
          'For one creator posting a few videos a week, Post0 Pro costs $14.99 a month or $99.99 a year, compared with $35 a month for Repurpose.io Starter.',
      },
    ],
  },
];

export const findPost0Comparison = (slug: string) =>
  POST0_COMPARISONS.find((item) => item.slug === slug);
