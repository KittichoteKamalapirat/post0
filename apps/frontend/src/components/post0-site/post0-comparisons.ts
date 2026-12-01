import type { Post0Faq } from '@post0/frontend/components/post0-site/post0-site.config';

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
    title: 'Post0 vs Post Bridge (2026): Cross-Posting for Creators',
    description:
      'Post0 vs Post Bridge on price, accounts and workflow. Post Bridge is $39/month for 15 accounts; Post0 is built for one creator posting to TikTok, Reels, Shorts.',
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
          'You can connect several TikTok accounts to Post0 and choose which one each post goes to. A single Post0 batch goes to one account per platform, while Post Bridge can send one post to several accounts on the same platform at once.',
      },
    ],
  },
  {
    slug: 'buffer',
    name: 'Buffer',
    checkedOn: '2026-11-06',
    pricingUrl: 'https://buffer.com/pricing',
    title: 'Post0 vs Buffer (2026): Video Cross-Posting Compared',
    description:
      'Post0 vs Buffer for short video. Buffer charges per channel with a free plan for 3; Post0 posts one video to TikTok, Reels and Shorts with settings checked.',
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
    title: 'Post0 vs Repurpose.io (2026): Control vs Automation',
    description:
      'Post0 vs Repurpose.io on price and control. Repurpose.io auto-reposts from $35/month; Post0 posts one video with per-platform settings for $14.99/month.',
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
  {
    slug: 'post0',
    name: 'Post0',
    checkedOn: '2026-11-13',
    pricingUrl: 'https://post0.ai/pricing',
    title: 'Post0 vs Post0 (2026): Pricing, Platforms, Fit',
    description:
      'Post0 vs Post0 on price and fit. Post0 starts at $29/month for 5 channels across 30 platforms; Post0 posts one short video to TikTok, Reels and Shorts.',
    answer:
      'Pick Post0 if you manage many channels or brands, want 30 platforms, a team, AI image and video tools, or to self-host. Pick Post0 if you are one creator posting the same short video to your own TikTok, Instagram and YouTube and want a simpler, cheaper tool built only for that.',
    rows: [
      { label: 'Price', post0: post0Price, them: 'Standard $29/month (5 channels); Team $39 (10); Pro $49 (30); Ultimate $99 (100). About 20% less billed yearly' },
      { label: 'Free option', post0: 'First successful video batch free, unlimited drafts', them: '7-day free trial on every plan' },
      { label: 'Accounts', post0: 'Your own accounts, one per platform in each batch', them: '5 to 100 channels depending on plan' },
      { label: 'Platforms', post0: 'TikTok, Instagram, YouTube, plus Facebook Pages, Threads, LinkedIn, X', them: 'About 30, including Bluesky, Pinterest, Reddit, Discord, Telegram, Mastodon, WordPress and Medium' },
      { label: 'Built around', post0: 'One short video to several platforms, with each platform’s settings checked', them: 'A calendar and AI agent for scheduling all kinds of posts across many channels' },
      { label: 'Teams', post0: 'Solo creators', them: 'Unlimited team members from the Team plan up' },
      { label: 'AI assistants', post0: 'MCP server for ChatGPT and other MCP clients', them: 'MCP server, CLI and API on every plan' },
    ],
    theyAreBetterFor: [
      'Agencies and brands running many channels, with team members.',
      'Platforms Post0 does not cover, such as Bluesky, Pinterest, Reddit or Discord.',
      'Self-hosting on your own server, or built-in AI image and video generation.',
    ],
    post0IsBetterFor: [
      'A solo creator posting the same short video to TikTok, Reels and Shorts.',
      'A short flow that only asks what each video platform needs, instead of a full social media dashboard.',
      'Paying $14.99 a month instead of $29 when you only post to a few of your own accounts.',
    ],
    faq: [
      {
        question: 'Is Post0 cheaper than Post0?',
        answer:
          'For a solo creator, yes. Post0 Pro is $14.99 a month or $99.99 a year. Post0 starts at $29 a month (about $23 billed yearly) for 5 channels. If you need many channels or a team, Post0 gives you more for the money.',
      },
      {
        question: 'Does Post0 have a free plan?',
        answer:
          'Post0 has a 7-day free trial on every plan rather than a free plan. Post0’s free option is your first successful video batch, and drafts are always free.',
      },
    ],
  },
  {
    slug: 'shortsync',
    name: 'ShortSync',
    checkedOn: '2026-11-13',
    pricingUrl: 'https://www.shortsync.app/pricing',
    title: 'Post0 vs ShortSync (2026): Short Video Cross-Posting',
    description:
      'Post0 vs ShortSync for short video. ShortSync has a free plan with 5 uploads a month and 17 platforms; Post0 is $14.99/month for TikTok, Reels and Shorts.',
    answer:
      'Pick ShortSync if you want a free plan, 17 platforms, automatic reposting from a source account, or an inbox and DM automation. Pick Post0 if you mainly post to TikTok, Instagram and YouTube and want each platform’s settings checked before every post, for a little less a month.',
    rows: [
      { label: 'Price', post0: post0Price, them: 'Free; Creator $19.99/month; Team $59.99/month (20% off billed yearly)' },
      { label: 'Free option', post0: 'First successful video batch free, unlimited drafts', them: 'Free plan with 5 uploads a month, no card needed' },
      { label: 'Platforms', post0: 'TikTok, Instagram, YouTube, plus Facebook Pages, Threads, LinkedIn, X', them: '17, including Snapchat, Pinterest, Reddit, Bluesky, Mastodon and Google Business Profile' },
      { label: 'How posting works', post0: 'You pick the video and review each platform before it posts', them: 'Upload or bulk upload and schedule, or repost new posts from a source account automatically' },
      { label: 'Apps', post0: 'Web; iPhone app launching soon', them: 'Web, Android app; iOS app in beta on TestFlight' },
      { label: 'Extras', post0: 'Per-platform results for every post', them: 'Analytics, inbox, AI writing, DM automation (+$12/month on Creator)' },
    ],
    theyAreBetterFor: [
      'Trying it free for longer: 5 uploads every month on the free plan.',
      'Snapchat, Pinterest, Reddit and other platforms Post0 does not cover.',
      'Automatic reposting, bulk uploads, a social inbox and DM automation.',
    ],
    post0IsBetterFor: [
      'Creators who want to review TikTok, Instagram and YouTube settings for each video before it goes out.',
      'A tool built for one job, posting short video, instead of 17 platforms and an inbox.',
      'A slightly lower price: $14.99 a month or $99.99 a year vs $19.99 a month.',
    ],
    faq: [
      {
        question: 'Is ShortSync free?',
        answer:
          'ShortSync has a free plan with 5 uploads a month. Its Creator plan is $19.99 a month for unlimited uploads. Post0’s free option is your first successful video batch; Pro is $14.99 a month.',
      },
      {
        question: 'Does Post0 repost automatically like ShortSync?',
        answer:
          'No. Post0 publishes the video you choose to the platforms you choose, now or at a set time. If you want new posts on one account copied to others automatically, ShortSync’s repurposing feature does that.',
      },
    ],
  },
  {
    slug: 'later',
    name: 'Later',
    checkedOn: '2026-11-13',
    pricingUrl: 'https://later.com/pricing/',
    title: 'Post0 vs Later (2026): Pricing and Video Posting',
    description:
      'Post0 vs Later for creators. Later starts at $18.75/month billed yearly with a 30-post limit per profile; Post0 posts one video to TikTok, Reels and Shorts.',
    answer:
      'Pick Later if you want a visual planner for Instagram and other networks, Pinterest or Snapchat, team seats, and Instagram analytics. Pick Post0 if your job is getting one short video onto TikTok, Instagram Reels and YouTube Shorts with each platform’s settings handled, without monthly post limits.',
    rows: [
      { label: 'Price', post0: post0Price, them: 'Billed yearly: Starter $18.75/month; Growth $37.50/month; Scale $82.50/month' },
      { label: 'Free option', post0: 'First successful video batch free, unlimited drafts', them: '14-day free trial' },
      { label: 'Post limits', post0: 'Unlimited batches on Pro', them: 'Starter 30 posts per profile a month; Growth 180; Scale unlimited' },
      { label: 'Accounts', post0: 'Your own accounts, one per platform in each batch', them: 'Starter: 1 social set (one profile per platform); Growth 2; Scale 6' },
      { label: 'Platforms', post0: 'TikTok, Instagram, YouTube, plus Facebook Pages, Threads, LinkedIn, X', them: 'Instagram, Facebook, Threads, Pinterest, TikTok, LinkedIn, YouTube, Snapchat' },
      { label: 'Built around', post0: 'One short video to several platforms', them: 'A visual planner and analytics for all post types, Instagram first' },
    ],
    theyAreBetterFor: [
      'Planning an Instagram grid visually, with analytics history.',
      'Pinterest and Snapchat, and teams of 2 to 4 people.',
      'Image and carousel posts as well as video.',
    ],
    post0IsBetterFor: [
      'Posting one short video to TikTok, Reels and Shorts in one step.',
      'No monthly post limit: Later Starter stops at 30 posts per profile.',
      'Posting to X, which Later does not support.',
    ],
    faq: [
      {
        question: 'How much does Later cost?',
        answer:
          'Billed yearly, Later Starter is $18.75 a month, Growth $37.50 and Scale $82.50, with a 14-day free trial. Post0 Pro is $14.99 a month or $99.99 a year.',
      },
      {
        question: 'Is Later good for TikTok and YouTube Shorts?',
        answer:
          'Later schedules to TikTok and YouTube, but it is built around a visual planner for many post types. If you mainly post the same short video to TikTok, Reels and Shorts, Post0 is built for exactly that.',
      },
    ],
  },
];

export const findPost0Comparison = (slug: string) =>
  POST0_COMPARISONS.find((item) => item.slug === slug);
