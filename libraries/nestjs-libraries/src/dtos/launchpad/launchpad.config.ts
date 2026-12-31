// What the launch site is called, wherever a person reads it
export const LAUNCHPAD_NAME = 'Launchcoco';

// The launch site has its own address, on the same servers as the app. Empty
// while the site is switched off. Only the server knows it
export const launchpadUrl = () => {
  const url = process.env.POST0_LAUNCHPAD_URL || '';
  return URL.canParse(url) ? new URL(url).origin : '';
};

// Whether a request, by its Host header, is for the launch site. The port is
// left out, as nginx does not pass it on
export const isLaunchpadHost = (host?: string | null) =>
  !!host &&
  !!launchpadUrl() &&
  host.replace(/:\d+$/, '') === new URL(launchpadUrl()).hostname;

export const LAUNCHPAD_CATEGORIES = [
  'Productivity',
  'AI',
  'Design',
  'Developer tools',
  'Marketing',
  'Money',
  'Health',
  'Food',
  'Games',
  'Other',
] as const;

export const LAUNCHPAD_PRICES = {
  free: 'Free',
  freemium: 'Free plan',
  paid: 'Paid',
} as const;

export const LAUNCHPAD_LENGTHS = {
  name: 40,
  tagline: 60,
  description: 500,
  makerName: 60,
  offer: 120,
  story: 500,
  categories: 3,
};

// The post a maker can put on X. In the email, and on the page with all posts
export const launchpadPost = (
  { name, tagline }: { name: string; tagline: string },
  link: string
) =>
  `${name} is live today.\n\n${
    /[.!?]$/.test(tagline) ? tagline : `${tagline}.`
  }\n\nIt is on ${LAUNCHPAD_NAME} this week: ${link}`;

export type LaunchpadCategory = (typeof LAUNCHPAD_CATEGORIES)[number];
export type LaunchpadPrice = keyof typeof LAUNCHPAD_PRICES;

// What a product's own page says about it, to check before launching
export type LaunchpadDraft = {
  url: string;
  name: string;
  tagline: string;
  description: string;
  logo: string | null;
  picture: string | null;
  categories: LaunchpadCategory[];
};

export type LaunchpadProductView = {
  id: string;
  slug: string;
  url: string;
  name: string;
  tagline: string;
  description: string;
  logo: string | null;
  picture: string | null;
  categories: string[];
  price: string;
  makerName: string | null;
  makerX: string | null;
  storeUrl: string | null;
  videoUrl: string | null;
  offer: string | null;
  story: string | null;
  // the Monday it launches on, YYYY-MM-DD
  week: string;
  votes: number;
};

export type LaunchpadWeek = {
  week: string;
  // people can vote until the week is over
  open: boolean;
  thisWeek: string;
  lastWeek: string;
  products: LaunchpadProductView[];
};

export type LaunchpadMine = {
  products: (LaunchpadProductView & {
    state: 'waiting' | 'live' | 'over' | 'hidden';
  })[];
};
