export interface Post0LiveAgentRun {
  // true while no real run is set up: the page then says so above the numbers
  sample: boolean;
  account: string;
  platform: string;
  // first day of the run, UTC, YYYY-MM-DD
  startDate: string;
  // 0 before the first day
  day: number;
  totalDays: number;
  // only from platforms that share the number
  followers?: number;
  views: number;
  postCount: number;
  // only on the sample: a real run has no measured cost yet
  aiSpend?: string;
  notes: { day: number; text: string }[];
  // views are missing while the platform has not answered for a post
  posts: { day: number; hook: string; views?: number; url?: string }[];
}

export const POST0_LIVE_AGENT_SAMPLE: Post0LiveAgentRun = {
  sample: true,
  account: 'Sample account',
  platform: 'TikTok',
  startDate: '2027-01-07',
  day: 12,
  totalDays: 30,
  followers: 1284,
  views: 96400,
  postCount: 12,
  aiSpend: '$1.10',
  notes: [
    {
      day: 12,
      text: 'Posts with a number in the first line got 3 times the views. All seven posts this week start with a number.',
    },
    {
      day: 9,
      text: 'The slideshow beat both videos. Next week is 5 slideshows and 2 videos instead of 3 and 4.',
    },
    {
      day: 5,
      text: 'Posting at 18:00 did better than 12:00 on four of five days. Everything moves to 18:00.',
    },
  ],
  posts: [
    { day: 2, hook: 'Tips for a better serve', views: 640 },
    { day: 4, hook: 'Stop bending your elbow here', views: 9700 },
    {
      day: 8,
      hook: '3 serve mistakes that cost you every game',
      views: 41200,
    },
    {
      day: 11,
      hook: 'I fixed my toss in 7 days. Here is the drill.',
      views: 18900,
    },
  ],
};

export const POST0_LIVE_AGENT_SETUP = [
  'Make a Post0 account and connect your TikTok or Instagram.',
  'Add Post0 to Claude or ChatGPT.',
  'Ask it for a week of posts, saved as drafts. You approve each one before it goes out.',
];

export const post0BestFirst = (posts: Post0LiveAgentRun['posts']) =>
  [...posts].sort((a, b) => (b.views ?? -1) - (a.views ?? -1));
