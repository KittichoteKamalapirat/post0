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

// The badge for a maker's own site. Makers show it when they want to, nothing
// on the site depends on it. The three best of a week get their place on it
export const LAUNCHPAD_BADGE_SIZE = { width: 198, height: 56 };

export const launchpadBadge = (place: number | null) => {
  const label =
    place && place <= 3 ? `#${place} of the week on` : 'Launched on';
  const { width, height } = LAUNCHPAD_BADGE_SIZE;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label} ${LAUNCHPAD_NAME}"><rect x="1" y="1" width="${
    width - 2
  }" height="${
    height - 2
  }" rx="16" fill="#D9F1FA" stroke="#1F343D" stroke-width="2"/><svg x="12" y="8" width="36" height="40" viewBox="96 84 320 356"><path d="M256 96c-66 0-106 50-106 116v130h212V212c0-66-40-116-106-116Z" fill="#fff"/><g fill="#23282D"><circle cx="212" cy="206" r="15"/><circle cx="300" cy="206" r="15"/></g><path d="M232 228h48l-24 32Z" fill="#FFB02E" stroke="#FFB02E" stroke-width="16" stroke-linejoin="round"/><path d="M112 308 160 288 208 314 256 290 304 314 352 288 400 308C396 388 336 430 256 430S116 388 112 308Z" fill="#6E4129" stroke="#6E4129" stroke-width="14" stroke-linejoin="round"/></svg><g fill="#1F343D" font-family="-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"><text x="60" y="22" font-size="12">${label}</text><text x="60" y="42" font-size="20" font-weight="800" textLength="120" lengthAdjust="spacingAndGlyphs">${LAUNCHPAD_NAME}</text></g></svg>`;
};

export const launchpadBadgeCode = (page: string) =>
  `<a href="${page}"><img src="${page}/badge.svg" alt="Launched on ${LAUNCHPAD_NAME}" width="${LAUNCHPAD_BADGE_SIZE.width}" height="${LAUNCHPAD_BADGE_SIZE.height}"></a>`;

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
  // empty when the page does not make it clear
  price: LaunchpadPrice | '';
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
