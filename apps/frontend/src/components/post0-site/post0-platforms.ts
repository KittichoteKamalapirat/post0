import type { Post0Faq } from '@post0/frontend/components/post0-site/post0-site.config';

// /schedule/<slug> pages: one landing page per platform Post0 publishes to,
// for people searching "<platform> scheduler" or "schedule <platform> posts".
// Post Bridge ranks a page like this for each network; these are ours.
// Only claim what Post0 does today: check AGENTS.md (supported platforms) and
// the provider's DTO before adding a post type here. Caption limits mirror
// POST0_CAPTION_LIMITS in post0-platform.policy.ts.

export type Post0PlatformPage = {
  slug: string;
  name: string;
  // Main search query the page answers (for planning; not rendered).
  keyword: string;
  title: string;
  description: string;
  answer: string;
  // What you can publish to this platform from Post0.
  canPost: string[];
  // Account type and other things to know before connecting.
  before: string[];
  // Rows of the "Post0 vs the built-in scheduler" table.
  rows: { label: string; native: string; post0: string }[];
  goodFor: string[];
  notFor: string[];
  // Live blog posts, guides or tools about this platform.
  related: { href: string; label: string }[];
  faq: Post0Faq[];
  sources: { label: string; url: string }[];
  updatedOn: string;
};

const UPDATED_ON = '2026-12-18';

const oauthFaq = (name: string): Post0Faq => ({
  question: `Does Post0 need my ${name} password?`,
  answer: `No. You connect ${name} through its official sign-in, and Post0 publishes through ${name}’s official API. Post0 never sees your password, and you can disconnect at any time.`,
});

const reachFaq = (name: string): Post0Faq => ({
  question: `Do scheduled ${name} posts get less reach?`,
  answer: `${name} has not said that posts published through its official API are shown less. A scheduled post is published as a normal post at the time you pick.`,
});

export const POST0_PLATFORM_PAGES: Post0PlatformPage[] = [
  {
    slug: 'linkedin',
    name: 'LinkedIn',
    // OpenSEO 2026-12-19 (US): 1,600/mo, KD 14.
    keyword: 'linkedin post scheduler',
    title: 'LinkedIn Post Scheduler: Schedule LinkedIn Posts to Your Profile',
    description:
      'Write a LinkedIn post once, schedule it for the right morning, and send the same update to X, Threads and Facebook.',
    answer:
      'Post0 schedules text, image and video posts to your personal LinkedIn profile through LinkedIn’s official API. Pick a time, or send the same post to X, Threads, Facebook and Instagram in one go and adjust the text for each.',
    canPost: [
      'Text posts up to 3,000 characters',
      'Posts with images',
      'Video posts',
      'The same post to X, Threads, Facebook Pages and other channels at once, with separate text for each',
    ],
    before: [
      'Post0 publishes to personal LinkedIn profiles. Company Pages are not supported yet.',
      'LinkedIn asks you to sign in again from time to time. Post0 tells you when a profile needs to reconnect.',
    ],
    rows: [
      { label: 'Schedule ahead', native: 'Up to about 3 months', post0: 'Any date you pick' },
      { label: 'Same post to other platforms', native: 'No', post0: 'X, Threads, Facebook, Instagram and more' },
      { label: 'Calendar of everything scheduled', native: 'A list, LinkedIn only', post0: 'One calendar for every channel' },
      { label: 'Schedule from ChatGPT or Claude', native: 'No', post0: 'Yes, through MCP' },
    ],
    goodFor: [
      'Founders and freelancers who post on LinkedIn and X and are tired of copying the same update twice.',
      'People who write a week of posts on Sunday and want them to go out on weekday mornings.',
      'Anyone who wants to draft and schedule posts by asking ChatGPT or Claude.',
    ],
    notFor: [
      'Teams that manage LinkedIn Company Pages. Use a tool with Page support until Post0 adds it.',
      'Social media managers who need approvals, a shared inbox or LinkedIn analytics reports.',
    ],
    related: [
      { href: '/blog/how-to-schedule-linkedin-posts', label: 'How to schedule LinkedIn posts' },
      { href: '/mcp', label: 'Schedule posts from ChatGPT or Claude' },
    ],
    faq: [
      {
        question: 'Can I schedule LinkedIn posts without a paid tool?',
        answer:
          'Yes. LinkedIn’s own composer can schedule a post up to about three months ahead. Use a scheduler when you also post the same update elsewhere or want every channel in one calendar.',
      },
      {
        question: 'Can Post0 post to a LinkedIn Company Page?',
        answer:
          'Not yet. Post0 publishes to personal LinkedIn profiles today. Company Page support depends on LinkedIn’s Community Management API approval.',
      },
      oauthFaq('LinkedIn'),
      reachFaq('LinkedIn'),
    ],
    sources: [
      {
        label: 'Microsoft Learn: LinkedIn Posts API',
        url: 'https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api',
      },
      {
        label: 'Social Media Today: LinkedIn launches native post scheduling',
        url: 'https://www.socialmediatoday.com/news/LinkedIn-Launches-Native-Post-Scheduling-in-App/637428/',
      },
    ],
    updatedOn: UPDATED_ON,
  },
  {
    slug: 'x',
    name: 'X',
    // OpenSEO 2026-12-19 (US): 1,000/mo, KD 16.
    keyword: 'schedule tweets',
    title: 'Schedule Tweets: Post Scheduler for X (Twitter)',
    description:
      'Schedule posts on X with photos or video and send the same post to Threads, LinkedIn and Facebook in one step.',
    answer:
      'Post0 schedules posts to X through X’s official API, with up to four photos or one video. Write the post once, pick a time, and send it to Threads, LinkedIn and Facebook too, with a shorter version for X’s 280-character limit.',
    canPost: [
      'Posts up to 280 characters',
      'Up to four photos, or one video',
      'Who can reply: everyone, people you follow, or people you mention',
      'The same post to Threads, LinkedIn and Facebook Pages, each with its own text',
    ],
    before: [
      'Post0 connects the X account you are signed in to in your browser. To add a different account, switch accounts on x.com first.',
    ],
    rows: [
      { label: 'Schedule ahead', native: 'Up to 18 months on x.com', post0: 'Any date you pick' },
      { label: 'Same post to Threads and LinkedIn', native: 'No', post0: 'Yes, with separate text for each' },
      { label: 'Schedule from your phone', native: 'Rolling out in the app', post0: 'Yes, in the Post0 iPhone app' },
      { label: 'Schedule from ChatGPT or Claude', native: 'No', post0: 'Yes, through MCP' },
    ],
    goodFor: [
      'Builders who share progress on X and want the same update on Threads and LinkedIn.',
      'Creators who post a short video on X as well as TikTok, Reels and Shorts.',
    ],
    notFor: [
      'People who schedule long threads of replies. Post0 publishes single posts.',
      'Teams that need X analytics, listening or a shared inbox.',
    ],
    related: [
      { href: '/blog/how-to-schedule-posts-on-x', label: 'How to schedule posts on X' },
      { href: '/mcp', label: 'Schedule posts from ChatGPT or Claude' },
    ],
    faq: [
      {
        question: 'Can you schedule tweets for free?',
        answer:
          'Yes. On x.com, click the calendar icon in the composer and pick a time. A scheduler helps when you post the same update on other networks or want one calendar for everything.',
      },
      {
        question: 'Can Post0 schedule an X thread?',
        answer:
          'Not yet. Post0 publishes one post at a time to X. For a thread, schedule the first post in Post0 or use X’s own composer.',
      },
      oauthFaq('X'),
      reachFaq('X'),
    ],
    sources: [
      { label: 'X Developer Platform: X API', url: 'https://docs.x.com/x-api/introduction' },
      {
        label: 'Buffer: Can you schedule tweets? (web and mobile)',
        url: 'https://buffer.com/resources/schedule-retweets/',
      },
    ],
    updatedOn: UPDATED_ON,
  },
  {
    slug: 'threads',
    name: 'Threads',
    keyword: 'schedule threads posts',
    title: 'Schedule Threads Posts',
    description:
      'Schedule Threads posts with photos or video, and publish the same post to Instagram, X and LinkedIn from one place.',
    answer:
      'Post0 schedules text, photo and video posts to Threads through Meta’s official Threads API. Write once, pick a time, and send the same post to Instagram, X and LinkedIn with text that fits each platform.',
    canPost: [
      'Text posts up to 500 characters',
      'Photo and video posts',
      'The same post to Instagram, X, LinkedIn and Facebook Pages at once',
    ],
    before: [
      'Threads accounts are linked to an Instagram account. You sign in with Instagram to connect Threads.',
      'From 22 March 2027, Meta only lets public profiles of people aged 18 or over use scheduling apps with Threads. Private and under-18 profiles will be disconnected from every app.',
    ],
    rows: [
      { label: 'Schedule ahead', native: 'Reported as up to 75 days', post0: 'Any date you pick' },
      { label: 'Same post to Instagram and X', native: 'No', post0: 'Yes, with separate text for each' },
      { label: 'Calendar for every channel', native: 'No', post0: 'Yes' },
      { label: 'Schedule from ChatGPT or Claude', native: 'No', post0: 'Yes, through MCP' },
    ],
    goodFor: [
      'Creators who already post Reels and want the same video or update on Threads.',
      'People who post the same short update on X and Threads every day.',
    ],
    notFor: [
      'People who want to schedule replies or long chains of posts.',
      'Teams that need Threads analytics reports or a shared inbox.',
    ],
    related: [
      { href: '/blog/how-to-schedule-threads-posts', label: 'How to schedule Threads posts' },
      { href: '/blog/repurpose-tiktok-to-reels-and-shorts', label: 'Repurpose one video for every platform' },
    ],
    faq: [
      {
        question: 'Can you schedule posts on Threads natively?',
        answer:
          'Yes. In the Threads composer, open the menu, choose Schedule and pick a date and time. Scheduled posts wait in your drafts until they go out.',
      },
      oauthFaq('Threads'),
      reachFaq('Threads'),
    ],
    sources: [
      { label: 'Meta for Developers: Threads API', url: 'https://developers.facebook.com/docs/threads' },
      {
        label: 'MacRumors: Threads now lets you schedule posts',
        url: 'https://www.macrumors.com/2025/01/24/threads-now-lets-you-schedule-posts',
      },
      {
        label: 'Meta for Developers: Threads changelog (22 December 2026)',
        url: 'https://developers.facebook.com/documentation/threads/changelog',
      },
    ],
    updatedOn: '2027-01-02',
  },
  {
    slug: 'facebook',
    name: 'Facebook',
    // OpenSEO 2026-12-19 (US): 2,900/mo, KD 39.
    keyword: 'schedule facebook posts',
    title: 'Facebook Post Scheduler: Schedule Facebook Page Posts',
    description:
      'Schedule posts, photos and videos to your Facebook Page and send the same video to Instagram, TikTok and YouTube.',
    answer:
      'Post0 schedules text, photo and video posts and Stories to Facebook Pages through Meta’s official API. Upload a video once and send it to your Page, Instagram Reels, TikTok and YouTube Shorts in one batch.',
    canPost: [
      'Text posts, with an optional link preview',
      'Photo and video posts',
      'Stories (photo or video)',
      'The same video to Instagram, TikTok, YouTube and up to 10 destinations at once',
    ],
    before: [
      'Post0 publishes to Facebook Pages you manage. Meta does not let apps post to personal profiles.',
    ],
    rows: [
      { label: 'Schedule ahead', native: 'Meta Business Suite, weeks ahead', post0: 'Any date you pick' },
      { label: 'Same video to TikTok and YouTube', native: 'No', post0: 'Yes' },
      { label: 'Result for each platform', native: 'Facebook and Instagram only', post0: 'Every channel, with retry' },
      { label: 'Schedule from ChatGPT or Claude', native: 'No', post0: 'Yes, through MCP' },
    ],
    goodFor: [
      'Small business owners who post the same video to their Page, Instagram and TikTok.',
      'Creators who want their Reels and Shorts on Facebook too without another upload.',
    ],
    notFor: [
      'People who want to post to a personal profile or a Group. Meta’s API does not allow it.',
      'Teams that need ad management or a shared inbox for comments and messages.',
    ],
    related: [
      { href: '/blog/how-to-schedule-facebook-posts', label: 'How to schedule Facebook posts' },
      { href: '/guides/post-one-video-to-tiktok-instagram-youtube', label: 'Post one video everywhere at once' },
    ],
    faq: [
      {
        question: 'Can I schedule posts to my personal Facebook profile?',
        answer:
          'Not with Post0 or any other third-party app. Meta’s API only allows publishing to Pages. You can still schedule Page posts and Reels.',
      },
      oauthFaq('Facebook'),
      reachFaq('Facebook'),
    ],
    sources: [
      { label: 'Meta for Developers: Pages API posts', url: 'https://developers.facebook.com/docs/pages-api/posts' },
    ],
    updatedOn: UPDATED_ON,
  },
  {
    slug: 'pinterest',
    name: 'Pinterest',
    keyword: 'pinterest scheduler',
    title: 'Schedule Pinterest Pins',
    description:
      'Schedule image and video Pins to any board, and post the same video to TikTok, Reels and Shorts.',
    answer:
      'Post0 schedules image and video Pins to the Pinterest board you choose, through Pinterest’s official API. Add a title, description and link, pick a time, and send the same video to TikTok, Instagram and YouTube in the same batch.',
    canPost: [
      'Image Pins (one image per Pin)',
      'Video Pins',
      'Title, description and destination link',
      'The same video to TikTok, Instagram Reels and YouTube Shorts at once',
    ],
    before: [
      'Choose the board for each Pin when you publish.',
      'A Pinterest business account gives you analytics on Pinterest; Post0 works with personal and business accounts.',
    ],
    rows: [
      { label: 'Schedule ahead', native: 'Yes, in the Pin builder', post0: 'Any date you pick' },
      { label: 'Same video to TikTok, Reels and Shorts', native: 'No', post0: 'Yes' },
      { label: 'Schedule from ChatGPT or Claude', native: 'No', post0: 'Yes, through MCP' },
    ],
    goodFor: [
      'Recipe, craft, home and fashion creators whose short videos also work as Pins.',
      'Shops that want product videos on Pinterest and TikTok without uploading twice.',
    ],
    notFor: [
      'Pinners who schedule hundreds of image Pins from a spreadsheet. Use Pinterest’s bulk tools.',
    ],
    related: [
      { href: '/blog/how-to-schedule-pinterest-pins', label: 'How to schedule Pinterest Pins' },
      { href: '/mcp', label: 'Create Pins from ChatGPT or Claude' },
    ],
    faq: [
      {
        question: 'Can I pick the board for each Pin?',
        answer: 'Yes. Post0 lists your boards when you publish, and each Pin goes to the board you choose.',
      },
      oauthFaq('Pinterest'),
    ],
    sources: [
      { label: 'Pinterest Developers: API v5', url: 'https://developers.pinterest.com/docs/api/v5/' },
      {
        label: 'Pinterest: tools to help automate your Pin scheduling',
        url: 'https://create.pinterest.com/blog/tools-to-automate-pin-scheduling',
      },
    ],
    updatedOn: UPDATED_ON,
  },
  {
    slug: 'tiktok',
    name: 'TikTok',
    keyword: 'tiktok scheduler',
    title: 'Schedule TikTok Videos from Your Phone or Computer',
    description:
      'Schedule TikTok videos any day ahead, from the web or iPhone, and post the same video to Reels and Shorts with no watermark.',
    answer:
      'Post0 schedules TikTok videos through TikTok’s official Content Posting API, from the web or the Post0 iPhone app. Post directly, or send the video to your TikTok inbox to add a sound, and publish the same file to Reels and Shorts without a watermark.',
    canPost: [
      'Videos, posted directly or sent to your TikTok inbox as a draft',
      'Photo posts',
      'Privacy, comment, Duet and Stitch settings, as TikTok requires for every post',
      'Branded content and your-brand disclosure',
    ],
    before: [
      'TikTok decides which privacy options your account can use. Post0 shows only those.',
      'To add a trending sound, send the video to your TikTok inbox and finish it in the TikTok app.',
    ],
    rows: [
      { label: 'Schedule ahead', native: '15 minutes to 10 days, web only', post0: 'Any date you pick' },
      { label: 'Schedule from your phone', native: 'No', post0: 'Yes, in the Post0 iPhone app' },
      { label: 'Same video to Reels and Shorts', native: 'No', post0: 'Yes, no watermark' },
      { label: 'Several TikTok accounts', native: 'One at a time', post0: 'Yes, in one batch' },
    ],
    goodFor: [
      'Creators who post the same vertical video to TikTok, Reels and Shorts.',
      'App and product founders who run more than one TikTok account.',
    ],
    notFor: [
      'Videos that depend on a trending TikTok sound. Use the inbox option and finish in the app.',
    ],
    related: [
      { href: '/blog/how-to-schedule-tiktok-posts', label: 'How to schedule TikTok posts' },
      { href: '/blog/post-to-multiple-tiktok-accounts', label: 'Post to several TikTok accounts at once' },
      { href: '/tools/video-spec-checker', label: 'Check a video against TikTok’s limits' },
    ],
    faq: [
      {
        question: 'Can I schedule TikTok videos from my phone?',
        answer:
          'TikTok’s own scheduler is on the web only. The Post0 iPhone app schedules TikTok videos through TikTok’s official API.',
      },
      oauthFaq('TikTok'),
      reachFaq('TikTok'),
    ],
    sources: [
      {
        label: 'TikTok Content Posting API: direct post reference',
        url: 'https://developers.tiktok.com/doc/content-posting-api-reference-direct-post',
      },
      {
        label: 'TikTok content sharing guidelines',
        url: 'https://developers.tiktok.com/doc/content-sharing-guidelines',
      },
    ],
    updatedOn: UPDATED_ON,
  },
  {
    slug: 'instagram',
    name: 'Instagram',
    keyword: 'instagram scheduler',
    title: 'Schedule Instagram Reels, Posts and Stories',
    description:
      'Schedule Instagram Reels, photo and carousel posts and Stories, and send the same video to TikTok and YouTube Shorts.',
    answer:
      'Post0 schedules Reels, feed posts with one or more photos, and Stories to Instagram professional accounts through Meta’s official API. Add collaborators or a first comment, and send the same video to TikTok and YouTube Shorts in one batch.',
    canPost: [
      'Reels, including Trial Reels for non-followers',
      'Feed posts with one photo or a carousel',
      'Stories',
      'A first comment and collaborators',
    ],
    before: [
      'Instagram only lets apps publish to professional (Creator or Business) accounts. Switching is free and takes a minute.',
    ],
    rows: [
      { label: 'Schedule ahead', native: 'Up to 30 days in the app', post0: 'Any date you pick' },
      { label: 'Same video to TikTok and Shorts', native: 'No', post0: 'Yes, no watermark' },
      { label: 'Several Instagram accounts', native: 'One at a time', post0: 'Yes, in one batch' },
      { label: 'Schedule from ChatGPT or Claude', native: 'No', post0: 'Yes, through MCP' },
    ],
    goodFor: [
      'Creators who post every Reel to TikTok and Shorts too.',
      'People who run several Instagram accounts for different brands or apps.',
    ],
    notFor: [
      'Personal Instagram accounts. Switch to a professional account first.',
      'Teams that need comment moderation or DMs in one inbox.',
    ],
    related: [
      { href: '/blog/how-to-schedule-instagram-reels', label: 'How to schedule Instagram Reels' },
      { href: '/blog/switch-instagram-to-professional-account', label: 'Switch to a professional account' },
      { href: '/blog/post-to-multiple-instagram-accounts', label: 'Post to several Instagram accounts at once' },
    ],
    faq: [
      {
        question: 'Can Post0 post to a personal Instagram account?',
        answer:
          'No. Instagram only allows apps to publish to Creator and Business accounts. Switching is free and keeps your followers and posts.',
      },
      oauthFaq('Instagram'),
      reachFaq('Instagram'),
    ],
    sources: [
      {
        label: 'Meta: Instagram Platform content publishing',
        url: 'https://developers.facebook.com/docs/instagram-platform/content-publishing',
      },
    ],
    updatedOn: UPDATED_ON,
  },
  {
    slug: 'youtube',
    name: 'YouTube',
    keyword: 'schedule youtube shorts',
    title: 'Schedule YouTube Shorts and Videos',
    description:
      'Schedule YouTube Shorts and videos with a title, tags and thumbnail, and post the same video to TikTok and Reels.',
    answer:
      'Post0 uploads and schedules YouTube Shorts and regular videos through YouTube’s official API, with a title, description, tags, privacy and a custom thumbnail. Send the same vertical video to TikTok and Instagram Reels in the same batch.',
    canPost: [
      'Shorts and regular videos',
      'Title, description and tags',
      'Public, unlisted or private',
      'A custom thumbnail, where your channel allows it',
    ],
    before: [
      'Custom thumbnails need a verified YouTube channel.',
      'Signing in with Google does not give Post0 access to your channel. You connect YouTube separately.',
    ],
    rows: [
      { label: 'Schedule ahead', native: 'Yes, in YouTube Studio', post0: 'Any date you pick' },
      { label: 'Same video to TikTok and Reels', native: 'No', post0: 'Yes, no watermark' },
      { label: 'Schedule from your phone', native: 'Yes', post0: 'Yes, in the Post0 iPhone app' },
    ],
    goodFor: [
      'Short-form creators who post every vertical video to Shorts, TikTok and Reels.',
    ],
    notFor: [
      'Long-form YouTubers who need chapters, end screens or Premieres. Use YouTube Studio.',
    ],
    related: [
      { href: '/blog/how-to-schedule-youtube-shorts', label: 'How to schedule YouTube Shorts' },
      { href: '/blog/change-youtube-shorts-thumbnail', label: 'Change a Shorts thumbnail' },
    ],
    faq: [
      {
        question: 'Is a video under 3 minutes always a Short?',
        answer:
          'A vertical or square video up to 3 minutes is treated as a Short by YouTube. Post0 uploads your original file and YouTube decides.',
      },
      oauthFaq('YouTube'),
    ],
    sources: [
      {
        label: 'YouTube Data API: videos.insert',
        url: 'https://developers.google.com/youtube/v3/docs/videos/insert',
      },
      {
        label: 'YouTube Help: Shorts up to 3 minutes',
        url: 'https://support.google.com/youtube/answer/15424877',
      },
    ],
    updatedOn: UPDATED_ON,
  },
];

export const findPost0PlatformPage = (slug: string) =>
  POST0_PLATFORM_PAGES.find((item) => item.slug === slug);
