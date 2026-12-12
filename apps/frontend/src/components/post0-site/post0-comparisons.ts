import {
  POST0_FREE,
  POST0_LIMITS,
  POST0_PRO_PLANS,
  type Post0Faq,
} from '@post0/frontend/components/post0-site/post0-site.config';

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

const [monthly, yearly] = POST0_PRO_PLANS;
const proMonth = `${monthly.price} a month`;
const proPrices = `${monthly.price} a month or ${yearly.price} a year`;
const freeVideos = `${POST0_FREE.videosPerMonth} videos a month`;

const post0Price = `Free for ${freeVideos}; Pro ${monthly.price}/month or ${yearly.price}/year`;
const post0Free = `Free plan: ${freeVideos}, unlimited channels, no card needed`;
const post0Accounts = `As many as you like, several per platform; up to ${POST0_LIMITS.destinationsPerBatch} destinations per video`;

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
      'Pick Post Bridge if you run many accounts, need 10 platforms, or want a public API. Pick Post0 if you are one creator posting the same short video to your own TikTok, Instagram and YouTube and want to do it from your phone or ChatGPT for about half the price.',
    rows: [
      { label: 'Price', post0: post0Price, them: 'Marketer $39/month (15 accounts); Operator $99/month (99 accounts, then $1 each)' },
      { label: 'Free option', post0: post0Free, them: '7-day free trial' },
      { label: 'Accounts', post0: post0Accounts, them: '15 accounts on Marketer, several per platform allowed' },
      { label: 'Platforms', post0: 'TikTok, Instagram, YouTube, plus Facebook Pages, Threads, LinkedIn, X', them: 'X, Instagram, LinkedIn, Facebook, TikTok, YouTube, Bluesky, Threads, Pinterest, Google Business' },
      { label: 'Built around', post0: 'One short video to several platforms, from an iPhone', them: 'Scheduling text, image and video posts from a web dashboard' },
      { label: 'AI assistants', post0: 'Post from ChatGPT, Claude and other MCP clients, video upload included', them: 'MCP server and public API included' },
    ],
    theyAreBetterFor: [
      'Running many accounts, including several on the same platform.',
      'Posting to Bluesky, Pinterest or Google Business Profile.',
      'Building your own automations on a public REST API.',
    ],
    post0IsBetterFor: [
      'A solo creator posting the same video to their own TikTok, Reels and Shorts.',
      'Publishing from an iPhone instead of a desktop dashboard.',
      `Paying ${proMonth} instead of $39 when you only have a few accounts, or nothing for ${freeVideos}.`,
    ],
    faq: [
      {
        question: 'Is Post0 cheaper than Post Bridge?',
        answer:
          `Yes for a solo creator. Post0 is free for ${freeVideos}, and Pro is ${proPrices}. Post Bridge starts at $39 a month for 15 accounts. If you need more than a handful of accounts, Post Bridge is the better value.`,
      },
      {
        question: 'Can Post0 post to several TikTok accounts like Post Bridge?',
        answer:
          'Yes. You can connect several TikTok accounts to Post0 and send one post to several of them in the same batch, with each account used once.',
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
      { label: 'Free option', post0: post0Free, them: 'Free plan: 3 channels, 10 scheduled posts per channel; 14-day trial on paid plans' },
      { label: 'Pricing model', post0: 'Flat price, unlimited channels', them: 'Per channel' },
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
          `Buffer has a free plan with 3 channels and 10 scheduled posts per channel. Post0’s free plan covers ${freeVideos} on as many channels as you like.`,
      },
      {
        question: 'How much does Buffer cost for TikTok, Instagram and YouTube?',
        answer:
          `Three channels on Buffer Essentials cost $15 a month billed yearly ($180 a year) at $5 per channel. Post0 Pro is ${yearly.price} a year with unlimited channels.`,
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
      `Post0 vs Repurpose.io on price and control. Repurpose.io auto-reposts from $35/month; Post0 posts one video with per-platform settings, free for ${freeVideos}.`,
    answer:
      'Repurpose.io is better if you want hands-free reposting: it watches one account and republishes to others automatically. Post0 is better if you want to choose each post, adjust the caption and settings per platform, and pay less.',
    rows: [
      { label: 'Price', post0: post0Price, them: 'Starter $35/month or $349/year; Pro $79/month; Agency $179/month' },
      { label: 'Free option', post0: post0Free, them: '14-day trial or 10 published videos, no card needed' },
      { label: 'Accounts', post0: post0Accounts, them: 'Starter: up to 3 accounts per network' },
      { label: 'How posting works', post0: 'You pick the video and review each platform before it posts', them: 'Automatic: new posts on a source account are republished to other networks' },
      { label: 'Video volume', post0: `${freeVideos} free; unlimited on Pro`, them: 'Starter: 5,000 published videos/month; Pro: unlimited' },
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
      `A lower price for one creator: ${proMonth} vs $35, and a free plan.`,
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
          `For one creator posting a few videos a week, Post0 is free for ${freeVideos}, and Pro costs ${proPrices}, compared with $35 a month for Repurpose.io Starter.`,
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
      `Post0 vs ShortSync for short video. Both have a free plan for 5 videos a month; ShortSync covers 17 platforms, Post0 checks TikTok, Reels and Shorts settings. Pro is ${proMonth}.`,
    answer:
      'Pick ShortSync if you want 17 platforms, automatic reposting from a source account, or an inbox and DM automation. Pick Post0 if you mainly post to TikTok, Instagram and YouTube and want each platform’s settings checked before every post, with unlimited channels on the free plan.',
    rows: [
      { label: 'Price', post0: post0Price, them: 'Free; Creator $19.99/month; Team $59.99/month (20% off billed yearly)' },
      { label: 'Free option', post0: post0Free, them: 'Free plan with 5 uploads a month, no card needed' },
      { label: 'Platforms', post0: 'TikTok, Instagram, YouTube, plus Facebook Pages, Threads, LinkedIn, X', them: '17, including Snapchat, Pinterest, Reddit, Bluesky, Mastodon and Google Business Profile' },
      { label: 'How posting works', post0: 'You pick the video and review each platform before it posts', them: 'Upload or bulk upload and schedule, or repost new posts from a source account automatically' },
      { label: 'Apps', post0: 'Web, plus ChatGPT and Claude; iPhone app coming to the App Store', them: 'Web, Android app; iOS app in beta on TestFlight' },
      { label: 'Extras', post0: 'Per-platform results for every post', them: 'Analytics, inbox, AI writing, DM automation (+$12/month on Creator)' },
    ],
    theyAreBetterFor: [
      'Snapchat, Pinterest, Reddit and other platforms Post0 does not cover.',
      'Automatic reposting, bulk uploads, a social inbox and DM automation.',
    ],
    post0IsBetterFor: [
      'Creators who want to review TikTok, Instagram and YouTube settings for each video before it goes out.',
      'A tool built for one job, posting short video, instead of 17 platforms and an inbox.',
      `Unlimited channels on the free plan, and ${yearly.price} a year for Pro.`,
    ],
    faq: [
      {
        question: 'Is ShortSync free?',
        answer:
          `ShortSync has a free plan with 5 uploads a month. Its Creator plan is $19.99 a month for unlimited uploads. Post0 is also free for ${freeVideos}, with unlimited channels; Pro is ${proPrices}.`,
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
      { label: 'Free option', post0: post0Free, them: '14-day free trial' },
      { label: 'Post limits', post0: `${freeVideos} free; unlimited on Pro`, them: 'Starter 30 posts per profile a month; Growth 180; Scale unlimited' },
      { label: 'Accounts', post0: post0Accounts, them: 'Starter: 1 social set (one profile per platform); Growth 2; Scale 6' },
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
          `Billed yearly, Later Starter is $18.75 a month, Growth $37.50 and Scale $82.50, with a 14-day free trial. Post0 is free for ${freeVideos}; Pro is ${proPrices}.`,
      },
      {
        question: 'Is Later good for TikTok and YouTube Shorts?',
        answer:
          'Later schedules to TikTok and YouTube, but it is built around a visual planner for many post types. If you mainly post the same short video to TikTok, Reels and Shorts, Post0 is built for exactly that.',
      },
    ],
  },
  {
    slug: 'oneup',
    name: 'OneUp',
    checkedOn: '2026-12-10',
    pricingUrl: 'https://www.oneupapp.io/price',
    title: 'Post0 vs OneUp (2026): Price, Accounts and Video Posting',
    description: `Post0 vs OneUp for creators. OneUp starts at $25/month (or $15 billed yearly) for 5 accounts; Post0 is free for ${POST0_FREE.videosPerMonth} videos a month on unlimited channels.`,
    answer:
      'Pick OneUp if you want a full social media manager: an inbox for comments and DMs, approvals, recurring posts, bulk uploads from a spreadsheet, and 12 networks including Pinterest and Google Business. Pick Post0 if your job is getting one short video onto TikTok, Instagram and YouTube with each platform’s settings checked, with a free plan and no account cap.',
    rows: [
      { label: 'Price', post0: post0Price, them: 'Basic $25/month or $180/year (5 accounts); Intermediate $48; Growth $84; Business $240 (billed yearly)' },
      { label: 'Free option', post0: post0Free, them: '7-day free trial, no free plan' },
      { label: 'Accounts', post0: post0Accounts, them: 'Basic: 5 accounts, 300 scheduled posts; extra accounts $5/month each' },
      { label: 'Platforms', post0: 'TikTok, Instagram, YouTube, plus Facebook Pages, Threads, LinkedIn, X', them: 'Facebook, Instagram, TikTok, YouTube, X, LinkedIn, Threads, Pinterest, Google Business, Snapchat, Bluesky, Discord' },
      { label: 'Built around', post0: 'One short video to several platforms, checked per platform', them: 'A scheduler plus inbox, approvals and reporting for all post types' },
      { label: 'AI assistants', post0: 'Post from ChatGPT, Claude and other MCP clients, video upload included', them: 'Posting, analytics and reply APIs, plus an MCP server' },
    ],
    theyAreBetterFor: [
      'Replying to comments and DMs from one inbox.',
      'Approvals, team seats and client reports.',
      'Recurring posts and bulk uploads from a CSV or Google Sheet.',
      'Pinterest, Google Business, Snapchat and Bluesky.',
    ],
    post0IsBetterFor: [
      `A free plan: ${POST0_FREE.videosPerMonth} videos a month with no trial clock.`,
      'Unlimited channels on every plan instead of 5 accounts on Basic.',
      'Checking TikTok privacy and disclosure, the YouTube title and Instagram settings before each video goes out.',
    ],
    faq: [
      {
        question: 'Is OneUp free?',
        answer:
          `No. OneUp has a 7-day free trial, then Basic is $25 a month or $180 a year for 5 accounts. Post0 is free for ${POST0_FREE.videosPerMonth} videos a month, and Pro is ${proPrices}.`,
      },
      {
        question: 'Does OneUp support Instagram Trial Reels?',
        answer:
          'Yes, OneUp can schedule Instagram Trial Reels, Stories and collab posts. Post0 focuses on Reels posted to your followers, alongside TikTok and YouTube Shorts.',
      },
    ],
  },
  {
    slug: 'publer',
    name: 'Publer',
    checkedOn: '2026-12-10',
    pricingUrl: 'https://publer.com/help/en/article/what-are-publers-plans-and-pricing-15h4yqh',
    title: 'Post0 vs Publer (2026): Free Plans and Video Posting',
    description: `Post0 vs Publer. Publer is free for 3 accounts and priced per account after that; Post0 is free for ${POST0_FREE.videosPerMonth} videos a month on unlimited channels.`,
    answer:
      'Pick Publer if you want a cheap all-round scheduler for text, image and video posts on many networks, with post recycling, RSS automation and analytics. Pick Post0 if you mainly post short video to TikTok, Instagram and YouTube and want each platform’s settings checked, on as many channels as you like.',
    rows: [
      { label: 'Price', post0: post0Price, them: 'Free; Professional from $5/month and Business from $10/month for one account, more per extra account (20% off yearly)' },
      { label: 'Free option', post0: post0Free, them: 'Free plan: 3 accounts (not X), 10 scheduled posts per account at a time' },
      { label: 'Pricing model', post0: 'Flat price, unlimited channels', them: 'Per account and per team member' },
      { label: 'Platforms', post0: 'TikTok, Instagram, YouTube, plus Facebook Pages, Threads, LinkedIn, X', them: 'Facebook, Instagram, X, LinkedIn, Pinterest, Google Business, YouTube, TikTok, Threads, Bluesky, Mastodon, Telegram, WordPress' },
      { label: 'Built around', post0: 'One short video to several platforms, checked per platform', them: 'A calendar for all post types, with bulk scheduling and recycling' },
      { label: 'AI assistants', post0: 'Post from ChatGPT, Claude and other MCP clients on both plans', them: 'API and MCP server on the Business plan' },
    ],
    theyAreBetterFor: [
      'A low price for one or two accounts.',
      'Bulk scheduling, post recycling and RSS automation.',
      'Pinterest, Google Business, Bluesky, Mastodon and Telegram.',
    ],
    post0IsBetterFor: [
      'One flat price no matter how many channels you connect.',
      'Checking TikTok privacy and disclosure, the YouTube title and Instagram settings before each video goes out.',
      'Posting from ChatGPT or Claude on the free plan, without a Business subscription.',
    ],
    faq: [
      {
        question: 'Is Publer free?',
        answer:
          `Publer has a free plan with 3 accounts (X is not included) and 10 scheduled posts per account at a time. Post0 is free for ${POST0_FREE.videosPerMonth} videos a month on as many channels as you like.`,
      },
      {
        question: 'Is Publer cheaper than Post0?',
        answer:
          `For one or two accounts, usually yes: Publer Professional starts at $5 a month per account. Post0 Pro is ${proPrices} for unlimited channels, so it can cost less once you post to four or more accounts.`,
      },
    ],
  },
];

export const findPost0Comparison = (slug: string) =>
  POST0_COMPARISONS.find((item) => item.slug === slug);
