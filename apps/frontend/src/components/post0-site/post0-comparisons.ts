import {
  POST0_FREE,
  POST0_PLATFORM_SUMMARY,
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
  // One row of the all-tools table on /compare. Keep each cell short.
  overview: {
    free: string;
    paidFrom: string;
    // Lowest monthly price in paidFrom, for the price chart.
    paidFromUsd: number;
    // A plain fact about what the tool does best, never a ranking.
    badge: string;
    bestFor: string;
  };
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

// Most searched first (US brand searches per month, OpenSEO, 2026-12-19).
// Hootsuite leads: "buffer" is a common word, so its brand volume is unclear.
export const POST0_COMPARISONS: Post0Comparison[] = [
  {
    slug: 'hootsuite',
    name: 'Hootsuite',
    checkedOn: '2026-12-19',
    pricingUrl: 'https://www.hootsuite.com/plans',
    overview: {
      free: '14-day trial',
      paidFrom: '$99 per user/month ($69 billed yearly)',
      paidFromUsd: 69,
      badge: 'Built for teams',
      bestFor: 'Running social media for a brand or agency team',
    },
    title: 'Hootsuite Alternative for Creators (2026): Post0 vs Hootsuite',
    description: `Post0 vs Hootsuite. Hootsuite starts at $99 per user a month ($69 billed yearly) for 5 accounts; Post0 is free for ${POST0_FREE.videosPerMonth} videos a month, then ${proMonth}.`,
    answer:
      'Pick Hootsuite if you are a brand or agency team that needs a social inbox, listening, approvals and reports across many accounts. Pick Post0 if you are a creator or small business posting short video to your own TikTok, Instagram and YouTube and do not want to pay $69 to $99 a month per user.',
    rows: [
      {
        label: 'Price',
        post0: post0Price,
        them: 'Essentials $99 per user/month, or $69/month billed yearly; Standard $149 ($99 yearly); Professional $299 ($199 yearly); Advanced $499 ($399 yearly)',
      },
      {
        label: 'Free option',
        post0: post0Free,
        them: '14-day free trial, no free plan',
      },
      {
        label: 'Accounts',
        post0: post0Accounts,
        them: '5 accounts on Essentials, 10 on Standard, unlimited from Professional',
      },
      {
        label: 'Platforms',
        post0: POST0_PLATFORM_SUMMARY,
        them: 'Instagram, Facebook, TikTok, LinkedIn, X, YouTube, Pinterest, Threads, Google Business Profile, WhatsApp',
      },
      {
        label: 'Built around',
        post0: 'One short video to several platforms, checked per platform',
        them: 'A full social media suite: publishing, inbox, listening, analytics and team workflows',
      },
      {
        label: 'AI assistants',
        post0: 'Post from ChatGPT, Claude and other MCP clients on both plans',
        them: 'OwlyWriter AI for captions inside Hootsuite',
      },
    ],
    theyAreBetterFor: [
      'Teams that need approvals, roles and shared inboxes for comments and messages.',
      'Social listening and detailed analytics reports for clients or managers.',
      'Brands running many accounts across Google Business, WhatsApp and more.',
    ],
    post0IsBetterFor: [
      `A solo creator who pays ${proMonth} instead of $69 to $99 a month per user.`,
      'Posting the same short video to TikTok, Reels and Shorts in one step, with each platform’s settings checked.',
      `Starting for free: ${freeVideos} with as many channels as you like.`,
    ],
    faq: [
      {
        question: 'Is there a free Hootsuite alternative?',
        answer: `Yes. Post0 is free for ${freeVideos} on as many channels as you like, with no card needed. Hootsuite has a 14-day trial and no free plan.`,
      },
      {
        question: 'Why is Hootsuite so expensive?',
        answer:
          'Hootsuite is priced for teams and agencies: its plans include a social inbox, listening, approvals and reports, and the price is per user. If you only need to publish, a publishing tool like Post0 costs much less.',
      },
      {
        question: 'Can I move from Hootsuite to Post0?',
        answer:
          'Yes. Connect your TikTok, Instagram, YouTube and other accounts to Post0 with each platform’s own sign-in, then schedule new posts there. Posts already scheduled in Hootsuite stay in Hootsuite, so let them go out or cancel them first.',
      },
    ],
  },
  {
    slug: 'buffer',
    name: 'Buffer',
    checkedOn: '2026-11-06',
    pricingUrl: 'https://buffer.com/pricing',
    overview: {
      free: '3 channels, 10 scheduled posts each',
      paidFrom: '$5 per channel/month, billed yearly',
      paidFromUsd: 5,
      badge: 'Simple calendar',
      bestFor: 'All post types on a calendar, with team approvals',
    },
    title: 'Post0 vs Buffer (2026): Video Cross-Posting Compared',
    description:
      'Post0 vs Buffer for short video. Buffer charges per channel with a free plan for 3; Post0 posts one video to TikTok, Reels and Shorts with settings checked.',
    answer:
      'Buffer is the better pick if you want a free plan, a web calendar for many kinds of posts, or team approvals. Post0 is the better pick if your main job is getting one short video onto TikTok, Instagram Reels and YouTube Shorts with each platform’s settings handled, from your phone.',
    rows: [
      {
        label: 'Price',
        post0: post0Price,
        them: 'Free for 3 channels; Essentials $5 per channel per month billed yearly ($60/year); Team $10 per channel per month billed yearly',
      },
      {
        label: 'Free option',
        post0: post0Free,
        them: 'Free plan: 3 channels, 10 scheduled posts per channel; 14-day trial on paid plans',
      },
      {
        label: 'Pricing model',
        post0: 'Flat price, unlimited channels',
        them: 'Per channel',
      },
      {
        label: 'Platforms',
        post0: POST0_PLATFORM_SUMMARY,
        them: 'Instagram, Facebook, TikTok, LinkedIn, X, YouTube, Threads, Pinterest, Google Business Profile, Bluesky, Mastodon, Substack',
      },
      {
        label: 'Built around',
        post0: 'One short video to several platforms',
        them: 'A queue and calendar for all post types, plus analytics',
      },
      {
        label: 'Teams',
        post0: 'Solo creators',
        them: 'Team plan with approvals and access levels',
      },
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
        answer: `Buffer has a free plan with 3 channels and 10 scheduled posts per channel. Post0’s free plan covers ${freeVideos} on as many channels as you like.`,
      },
      {
        question:
          'How much does Buffer cost for TikTok, Instagram and YouTube?',
        answer: `Three channels on Buffer Essentials cost $15 a month billed yearly ($180 a year) at $5 per channel. Post0 Pro is ${yearly.price} a year with unlimited channels.`,
      },
    ],
  },
  {
    slug: 'later',
    name: 'Later',
    checkedOn: '2026-11-13',
    pricingUrl: 'https://later.com/pricing/',
    overview: {
      free: '14-day trial',
      paidFrom: '$18.75/month, billed yearly',
      paidFromUsd: 18.75,
      badge: 'Visual Instagram planner',
      bestFor: 'Planning an Instagram feed visually',
    },
    title: 'Post0 vs Later (2026): Pricing and Video Posting',
    description:
      'Post0 vs Later for creators. Later starts at $18.75/month billed yearly with a 30-post limit per profile; Post0 posts one video to TikTok, Reels and Shorts.',
    answer:
      'Pick Later if you want a visual planner for Instagram and other networks, Snapchat, team seats, and Instagram analytics. Pick Post0 if your job is getting one short video onto TikTok, Instagram Reels and YouTube Shorts with each platform’s settings handled, without monthly post limits.',
    rows: [
      {
        label: 'Price',
        post0: post0Price,
        them: 'Billed yearly: Starter $18.75/month; Growth $37.50/month; Scale $82.50/month',
      },
      { label: 'Free option', post0: post0Free, them: '14-day free trial' },
      {
        label: 'Post limits',
        post0: `${freeVideos} free; unlimited on Pro`,
        them: 'Starter 30 posts per profile a month; Growth 180; Scale unlimited',
      },
      {
        label: 'Accounts',
        post0: post0Accounts,
        them: 'Starter: 1 social set (one profile per platform); Growth 2; Scale 6',
      },
      {
        label: 'Platforms',
        post0: POST0_PLATFORM_SUMMARY,
        them: 'Instagram, Facebook, Threads, Pinterest, TikTok, LinkedIn, YouTube, Snapchat',
      },
      {
        label: 'Built around',
        post0: 'One short video to several platforms',
        them: 'A visual planner and analytics for all post types, Instagram first',
      },
    ],
    theyAreBetterFor: [
      'Planning an Instagram grid visually, with analytics history.',
      'Snapchat and teams of 2 to 4 people.',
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
        answer: `Billed yearly, Later Starter is $18.75 a month, Growth $37.50 and Scale $82.50, with a 14-day free trial. Post0 is free for ${freeVideos}; Pro is ${proPrices}.`,
      },
      {
        question: 'Is Later good for TikTok and YouTube Shorts?',
        answer:
          'Later schedules to TikTok and YouTube, but it is built around a visual planner for many post types. If you mainly post the same short video to TikTok, Reels and Shorts, Post0 is built for exactly that.',
      },
    ],
  },
  {
    slug: 'publer',
    name: 'Publer',
    checkedOn: '2026-12-10',
    pricingUrl:
      'https://publer.com/help/en/article/what-are-publers-plans-and-pricing-15h4yqh',
    overview: {
      free: '3 accounts, 10 scheduled posts each',
      paidFrom: '$5/month for one account',
      paidFromUsd: 5,
      badge: 'Low price per account',
      bestFor: 'Low-cost scheduling of text, image and video',
    },
    title: 'Post0 vs Publer (2026): Free Plans and Video Posting',
    description: `Post0 vs Publer. Publer is free for 3 accounts and priced per account after that; Post0 is free for ${POST0_FREE.videosPerMonth} videos a month on unlimited channels.`,
    answer:
      'Pick Publer if you want a cheap all-round scheduler for text, image and video posts on many networks, with post recycling, RSS automation and analytics. Pick Post0 if you mainly post short video to TikTok, Instagram and YouTube and want each platform’s settings checked, on as many channels as you like.',
    rows: [
      {
        label: 'Price',
        post0: post0Price,
        them: 'Free; Professional from $5/month and Business from $10/month for one account, more per extra account (20% off yearly)',
      },
      {
        label: 'Free option',
        post0: post0Free,
        them: 'Free plan: 3 accounts (not X), 10 scheduled posts per account at a time',
      },
      {
        label: 'Pricing model',
        post0: 'Flat price, unlimited channels',
        them: 'Per account and per team member',
      },
      {
        label: 'Platforms',
        post0: POST0_PLATFORM_SUMMARY,
        them: 'Facebook, Instagram, X, LinkedIn, Pinterest, Google Business, YouTube, TikTok, Threads, Bluesky, Mastodon, Telegram, WordPress',
      },
      {
        label: 'Built around',
        post0: 'One short video to several platforms, checked per platform',
        them: 'A calendar for all post types, with bulk scheduling and recycling',
      },
      {
        label: 'AI assistants',
        post0: 'Post from ChatGPT, Claude and other MCP clients on both plans',
        them: 'API and MCP server on the Business plan',
      },
    ],
    theyAreBetterFor: [
      'A low price for one or two accounts.',
      'Bulk scheduling, post recycling and RSS automation.',
      'Google Business, Bluesky, Mastodon and Telegram.',
    ],
    post0IsBetterFor: [
      'One flat price no matter how many channels you connect.',
      'Checking TikTok privacy and disclosure, the YouTube title and Instagram settings before each video goes out.',
      'Posting from ChatGPT or Claude on the free plan, without a Business subscription.',
    ],
    faq: [
      {
        question: 'Is Publer free?',
        answer: `Publer has a free plan with 3 accounts (X is not included) and 10 scheduled posts per account at a time. Post0 is free for ${POST0_FREE.videosPerMonth} videos a month on as many channels as you like.`,
      },
      {
        question: 'Is Publer cheaper than Post0?',
        answer: `For one or two accounts, usually yes: Publer Professional starts at $5 a month per account. Post0 Pro is ${proPrices} for unlimited channels, so it can cost less once you post to four or more accounts.`,
      },
    ],
  },
  {
    slug: 'repurpose-io',
    name: 'Repurpose.io',
    checkedOn: '2026-12-19',
    pricingUrl: 'https://repurpose.io/pricing/',
    overview: {
      free: '10 free posts, no card needed',
      paidFrom: '$350/year (about $29/month)',
      paidFromUsd: 29.17,
      badge: 'Hands-free reposting',
      bestFor: 'Automatic reposting from one account to others',
    },
    title: 'Post0 vs Repurpose.io (2026): Control vs Automation',
    description: `Post0 vs Repurpose.io on price and control. Repurpose.io auto-reposts from $350 a year; Post0 posts one video with per-platform settings, free for ${freeVideos}.`,
    answer:
      'Repurpose.io is better if you want hands-free reposting: it watches one account and republishes to others automatically. Post0 is better if you want to choose each post, adjust the caption and settings per platform, and pay less.',
    rows: [
      {
        label: 'Price',
        post0: post0Price,
        them: 'Billed yearly: Starter $350, Pro $790, Agency $1,790 (monthly billing is also offered)',
      },
      {
        label: 'Free option',
        post0: post0Free,
        them: 'Free plan: 10 posts in total, no card needed',
      },
      {
        label: 'Accounts',
        post0: post0Accounts,
        them: 'Starter: up to 3 accounts per network',
      },
      {
        label: 'How posting works',
        post0: 'You pick the video and review each platform before it posts',
        them: 'Automatic: new posts on a source account are republished to other networks',
      },
      {
        label: 'Video volume',
        post0: `${freeVideos} free; unlimited on Pro`,
        them: 'Starter: 1,000 posts/month; Pro: unlimited',
      },
      {
        label: 'Platforms',
        post0: POST0_PLATFORM_SUMMARY,
        them: 'TikTok, Instagram Reels, Facebook, YouTube Shorts, Snapchat, Pinterest, X, LinkedIn and more',
      },
    ],
    theyAreBetterFor: [
      'Fully automatic reposting from one source account.',
      'High volume: thousands of videos a month across many accounts.',
      'Snapchat and other networks Post0 does not cover.',
    ],
    post0IsBetterFor: [
      'Choosing each post and adjusting it per platform before it goes out.',
      'Uploading your original file instead of re-sharing a downloaded copy.',
      `A lower price for one creator: ${proPrices} vs $350 a year, and a free plan you can keep.`,
    ],
    faq: [
      {
        question: 'Does Post0 automatically repost my TikToks?',
        answer:
          'No. Post0 publishes the video you choose to the platforms you choose, now or at a set time. If you want every TikTok to be reposted automatically, Repurpose.io is built for that.',
      },
      {
        question: 'Is there a cheaper alternative to Repurpose.io?',
        answer: `For one creator posting a few videos a week, Post0 is free for ${freeVideos}, and Pro costs ${proPrices}, compared with $350 a year for Repurpose.io Starter.`,
      },
    ],
  },
  {
    slug: 'postiz',
    name: 'Postiz',
    checkedOn: '2026-12-19',
    pricingUrl: 'https://postiz.com/pricing',
    overview: {
      free: '7-day trial, or free if you host it',
      paidFrom: '$29/month ($23 billed yearly)',
      paidFromUsd: 23,
      badge: 'Open source',
      bestFor: 'Open source you can host yourself',
    },
    title: 'Postiz Alternative (2026): Post0 vs Postiz Compared',
    description: `Post0 vs Postiz. Postiz is open source with hosted plans from $29 a month for 5 channels; Post0 is free for ${POST0_FREE.videosPerMonth} videos a month on unlimited channels.`,
    answer:
      'Both are open source under the AGPL and can be hosted yourself. Pick Postiz if you want many networks, a public API and team features. Pick Post0 if you mainly post short video to TikTok, Instagram and YouTube, want an iPhone app, and want a free plan or a lower flat price.',
    rows: [
      {
        label: 'Price',
        post0: post0Price,
        them: 'Standard $29/month ($23 billed yearly, 5 channels); Team $39 ($31, 10 channels); Pro $49 ($39, 30 channels); Ultimate $99 ($79, 100 channels)',
      },
      {
        label: 'Free option',
        post0: post0Free,
        them: '7-day free trial on hosted plans; free if you host it yourself',
      },
      {
        label: 'Pricing model',
        post0: 'Flat price, unlimited channels',
        them: 'Tiers by number of channels, unlimited posts',
      },
      {
        label: 'Self-hosting',
        post0: 'Yes, open source (AGPL), or use the hosted app',
        them: 'Yes, open source (AGPL)',
      },
      {
        label: 'Built around',
        post0:
          'One short video to several platforms, from the web, an iPhone or an AI assistant',
        them: 'A web calendar for all post types across 30+ networks',
      },
      {
        label: 'AI assistants',
        post0:
          'Post from ChatGPT, Claude and other MCP clients, video upload included',
        them: 'MCP server, CLI, public API and webhooks on all plans',
      },
    ],
    theyAreBetterFor: [
      'Many networks beyond the big ones, such as Reddit, Discord, Mastodon and Bluesky.',
      'Building automations on a public API and webhooks.',
    ],
    post0IsBetterFor: [
      'An iPhone app for posting the video you just filmed.',
      `A free plan (${freeVideos}) and one flat price for unlimited channels.`,
      'Checking TikTok privacy and disclosure, the YouTube title and Instagram settings before each video goes out.',
    ],
    faq: [
      {
        question: 'Is Postiz free?',
        answer:
          'Postiz is free if you host it yourself. The hosted plans start at $29 a month ($23 billed yearly) for 5 channels after a 7-day trial.',
      },
      {
        question: 'Which is better for TikTok, Reels and Shorts?',
        answer: `Both can post video to TikTok, Instagram and YouTube. Post0 is built for that one job: pick the video once, check each platform’s settings, and post from the web, an iPhone or ChatGPT. It is free for ${freeVideos}, then ${proPrices} for unlimited channels.`,
      },
    ],
  },
  {
    slug: 'post-bridge',
    name: 'Post Bridge',
    checkedOn: '2026-11-06',
    pricingUrl: 'https://www.post-bridge.com/pricing',
    overview: {
      free: '7-day trial',
      paidFrom: '$39/month',
      paidFromUsd: 39,
      badge: 'Many accounts',
      bestFor: 'Many accounts, or a public API',
    },
    title: 'Post0 vs Post Bridge (2026): Cross-Posting for Creators',
    description:
      'Post0 vs Post Bridge on price, accounts and workflow. Post Bridge is $39/month for 15 accounts; Post0 is built for one creator posting to TikTok, Reels, Shorts.',
    answer:
      'Pick Post Bridge if you run many accounts, need 10 platforms, or want a public API. Pick Post0 if you are one creator posting the same short video to your own TikTok, Instagram and YouTube and want to do it from your phone or ChatGPT for about half the price.',
    rows: [
      {
        label: 'Price',
        post0: post0Price,
        them: 'Marketer $39/month (15 accounts); Operator $99/month (99 accounts, then $1 each)',
      },
      { label: 'Free option', post0: post0Free, them: '7-day free trial' },
      {
        label: 'Accounts',
        post0: post0Accounts,
        them: '15 accounts on Marketer, several per platform allowed',
      },
      {
        label: 'Platforms',
        post0: POST0_PLATFORM_SUMMARY,
        them: 'X, Instagram, LinkedIn, Facebook, TikTok, YouTube, Bluesky, Threads, Pinterest, Google Business',
      },
      {
        label: 'Built around',
        post0: 'One short video to several platforms, from an iPhone',
        them: 'Scheduling text, image and video posts from a web dashboard',
      },
      {
        label: 'AI assistants',
        post0:
          'Post from ChatGPT, Claude and other MCP clients, video upload included',
        them: 'MCP server and public API included',
      },
    ],
    theyAreBetterFor: [
      'Running many accounts, including several on the same platform.',
      'Posting to Bluesky or Google Business Profile.',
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
        answer: `Yes for a solo creator. Post0 is free for ${freeVideos}, and Pro is ${proPrices}. Post Bridge starts at $39 a month for 15 accounts. If you need more than a handful of accounts, Post Bridge is the better value.`,
      },
      {
        question: 'Can Post0 post to several TikTok accounts like Post Bridge?',
        answer:
          'Yes. You can connect several TikTok accounts to Post0 and send one post to several of them in the same batch, with each account used once.',
      },
    ],
  },
  {
    slug: 'oneup',
    name: 'OneUp',
    checkedOn: '2026-12-10',
    pricingUrl: 'https://www.oneupapp.io/price',
    overview: {
      free: '7-day trial',
      paidFrom: '$25/month ($15 billed yearly)',
      paidFromUsd: 15,
      badge: 'Recurring posts',
      bestFor: 'Recurring posts, bulk uploads and an inbox',
    },
    title: 'Post0 vs OneUp (2026): Price, Accounts and Video Posting',
    description: `Post0 vs OneUp for creators. OneUp starts at $25/month (or $15 billed yearly) for 5 accounts; Post0 is free for ${POST0_FREE.videosPerMonth} videos a month on unlimited channels.`,
    answer:
      'Pick OneUp if you want a full social media manager: an inbox for comments and DMs, approvals, recurring posts, bulk uploads from a spreadsheet, and 12 networks including Pinterest and Google Business. Pick Post0 if your job is getting one short video onto TikTok, Instagram and YouTube with each platform’s settings checked, with a free plan and no account cap.',
    rows: [
      {
        label: 'Price',
        post0: post0Price,
        them: 'Basic $25/month or $180/year (5 accounts); Intermediate $48; Growth $84; Business $240 (billed yearly)',
      },
      {
        label: 'Free option',
        post0: post0Free,
        them: '7-day free trial, no free plan',
      },
      {
        label: 'Accounts',
        post0: post0Accounts,
        them: 'Basic: 5 accounts, 300 scheduled posts; extra accounts $5/month each',
      },
      {
        label: 'Platforms',
        post0: POST0_PLATFORM_SUMMARY,
        them: 'Facebook, Instagram, TikTok, YouTube, X, LinkedIn, Threads, Pinterest, Google Business, Snapchat, Bluesky, Discord',
      },
      {
        label: 'Built around',
        post0: 'One short video to several platforms, checked per platform',
        them: 'A scheduler plus inbox, approvals and reporting for all post types',
      },
      {
        label: 'AI assistants',
        post0:
          'Post from ChatGPT, Claude and other MCP clients, video upload included',
        them: 'Posting, analytics and reply APIs, plus an MCP server',
      },
    ],
    theyAreBetterFor: [
      'Replying to comments and DMs from one inbox.',
      'Approvals, team seats and client reports.',
      'Recurring posts and bulk uploads from a CSV or Google Sheet.',
      'Google Business, Snapchat and Bluesky.',
    ],
    post0IsBetterFor: [
      `A free plan: ${POST0_FREE.videosPerMonth} videos a month with no trial clock.`,
      'Unlimited channels on every plan instead of 5 accounts on Basic.',
      'Checking TikTok privacy and disclosure, the YouTube title and Instagram settings before each video goes out.',
    ],
    faq: [
      {
        question: 'Is OneUp free?',
        answer: `No. OneUp has a 7-day free trial, then Basic is $25 a month or $180 a year for 5 accounts. Post0 is free for ${POST0_FREE.videosPerMonth} videos a month, and Pro is ${proPrices}.`,
      },
      {
        question: 'Does OneUp support Instagram Trial Reels?',
        answer:
          'Yes, OneUp can schedule Instagram Trial Reels, Stories and collab posts. Post0 focuses on Reels posted to your followers, alongside TikTok and YouTube Shorts.',
      },
    ],
  },
  {
    slug: 'shortsync',
    name: 'ShortSync',
    checkedOn: '2026-12-19',
    pricingUrl: 'https://www.shortsync.app/pricing',
    overview: {
      free: '5 uploads a month',
      paidFrom: '$19.99/month',
      paidFromUsd: 19.99,
      badge: 'Social inbox',
      bestFor: '22 platforms, auto-reposting and an inbox',
    },
    title: 'Post0 vs ShortSync (2026): Short Video Cross-Posting',
    description: `Post0 vs ShortSync for short video. Both have a free plan for 5 videos a month; ShortSync covers 22 platforms, Post0 checks TikTok, Reels and Shorts settings. Pro is ${proMonth}.`,
    answer:
      'Pick ShortSync if you want 22 platforms, automatic reposting from a source account, or an inbox and DM automation. Pick Post0 if you mainly post to TikTok, Instagram and YouTube and want each platform’s settings checked before every post, with unlimited channels on the free plan.',
    rows: [
      {
        label: 'Price',
        post0: post0Price,
        them: 'Free; Creator $19.99/month; Team $59.99/month (20% off billed yearly)',
      },
      {
        label: 'Free option',
        post0: post0Free,
        them: 'Free plan with 5 uploads a month, no card needed',
      },
      {
        label: 'Platforms',
        post0: POST0_PLATFORM_SUMMARY,
        them: '22, including Snapchat, Pinterest, Reddit, Bluesky, Mastodon and Google Business Profile',
      },
      {
        label: 'How posting works',
        post0: 'You pick the video and review each platform before it posts',
        them: 'Upload or bulk upload and schedule, or repost new posts from a source account automatically',
      },
      {
        label: 'Apps',
        post0: 'Web and iPhone app, plus ChatGPT and Claude',
        them: 'Web, Android app; iOS app in beta on TestFlight',
      },
      {
        label: 'Extras',
        post0: 'Per-platform results for every post',
        them: 'Analytics, inbox, AI writing, DM automation (+$12/month on Creator)',
      },
    ],
    theyAreBetterFor: [
      'Snapchat, Reddit and other platforms Post0 does not cover.',
      'Automatic reposting, bulk uploads, a social inbox and DM automation.',
    ],
    post0IsBetterFor: [
      'Creators who want to review TikTok, Instagram and YouTube settings for each video before it goes out.',
      'A tool built for one job, posting short video, instead of 22 platforms and an inbox.',
      `Unlimited channels on the free plan, and ${yearly.price} a year for Pro.`,
    ],
    faq: [
      {
        question: 'Is ShortSync free?',
        answer: `ShortSync has a free plan with 5 uploads a month. Its Creator plan is $19.99 a month for unlimited uploads. Post0 is also free for ${freeVideos}, with unlimited channels; Pro is ${proPrices}.`,
      },
      {
        question: 'Does Post0 repost automatically like ShortSync?',
        answer:
          'No. Post0 publishes the video you choose to the platforms you choose, now or at a set time. If you want new posts on one account copied to others automatically, ShortSync’s repurposing feature does that.',
      },
    ],
  },
];

// Each competitor's own site icon, saved in public/post0/compare/<slug>.png.
// Post0's own row for the all-tools table on /compare.
const post0YearlyPerMonth = Math.round((yearly.priceValue / 12) * 100) / 100;
export const POST0_OVERVIEW = {
  free: `${freeVideos}, unlimited channels`,
  paidFrom: `${monthly.price}/month ($${post0YearlyPerMonth} billed yearly)`,
  paidFromUsd: post0YearlyPerMonth,
  badge: 'Built for short video',
  bestFor: 'One short video to your own TikTok, Instagram and YouTube',
};

// Where other tools beat Post0, said plainly on /compare. Each line matches a
// "they are better for" point on the comparison pages.
export const POST0_WEAK_SPOTS = [
  'No approval workflow or client reports for agencies.',
  'No shared inbox for comments and DMs.',
  'No automatic reposting from one account to the others.',
  'Fewer networks: no Bluesky, Google Business, Snapchat, Reddit or Mastodon.',
  'You can’t host it on your own server.',
];

export const post0ComparisonLogo = (slug: string) =>
  `/post0/compare/${slug}.png`;

export const findPost0Comparison = (slug: string) =>
  POST0_COMPARISONS.find((item) => item.slug === slug);

// The "which tool should I pick?" quiz on /compare and
// /tools/social-media-scheduler-quiz. Questions are asked in order from
// `start`; each option either goes to the next question or picks a tool. The
// same data draws the "how we decide" chart, so the chart is always the real
// logic. Every pick matches a "they are better for" point on that tool's
// comparison page. `pick` is a comparison slug, or 'post0' / 'post0-pro'.
export type Post0PickerOption = {
  label: string;
  next?: string;
  pick?: string;
  why: string;
};
export type Post0PickerQuestion = {
  id: string;
  question: string;
  options: Post0PickerOption[];
};

export const POST0_PICKER_START = 'need';
export const POST0_PICKER: Post0PickerQuestion[] = [
  {
    id: 'need',
    question: 'What do you need most?',
    options: [
      {
        label: 'Post the same short video to my own TikTok, Instagram and YouTube',
        next: 'accounts',
        why: 'Post0 is built for one short video sent to several channels.',
      },
      {
        label: 'Approvals and reports for a team or clients',
        pick: 'hootsuite',
        why: 'Hootsuite has approvals, client reports and per-user seats. Post0 has none of these.',
      },
      {
        label: 'Answer comments and DMs in one inbox',
        pick: 'shortsync',
        why: 'ShortSync has a social inbox and DM automation. Post0 has no inbox.',
      },
      {
        label: 'Repost automatically from one account to the others',
        pick: 'repurpose-io',
        why: 'Repurpose.io watches a source account and reposts on its own. Post0 posts only what you send it.',
      },
      {
        label: 'Plan how my Instagram grid looks',
        pick: 'later',
        why: 'Later has a visual Instagram planner.',
      },
      {
        label: 'Host the scheduler on my own server',
        pick: 'postiz',
        why: 'Postiz documents self-hosting with Docker.',
      },
      {
        label: 'Post to Bluesky, Mastodon or Reddit',
        pick: 'postiz',
        why: 'Postiz supports many more networks, including Bluesky, Mastodon and Reddit. Post0 covers 8.',
      },
    ],
  },
  {
    id: 'accounts',
    question: 'How many accounts do you post to?',
    options: [
      {
        label: 'Fewer than 15',
        next: 'content',
        why: 'Post0 has one flat price for unlimited channels.',
      },
      {
        label: '15 or more, for several brands',
        pick: 'post-bridge',
        why: 'Post Bridge plans are built around many accounts, starting at 15.',
      },
    ],
  },
  {
    id: 'content',
    question: 'What do you post?',
    options: [
      {
        label: 'Mostly short videos, sometimes photos',
        next: 'volume',
        why: 'Post0 checks each platform’s video settings before it posts.',
      },
      {
        label: 'Lots of text and link posts too',
        pick: 'buffer',
        why: 'Buffer puts every post type on one calendar, from $5 a channel.',
      },
      {
        label: 'The same posts on repeat, or big bulk uploads',
        pick: 'oneup',
        why: 'OneUp has recurring posts and bulk uploads.',
      },
    ],
  },
  {
    id: 'volume',
    question: 'How many videos do you post a month?',
    options: [
      {
        label: `${POST0_FREE.videosPerMonth} or fewer`,
        pick: 'post0',
        why: `Post0 Free covers ${freeVideos} on unlimited channels, with no card.`,
      },
      {
        label: `More than ${POST0_FREE.videosPerMonth}`,
        pick: 'post0-pro',
        why: `Post0 Pro removes the monthly limit for ${proMonth}.`,
      },
    ],
  },
];
