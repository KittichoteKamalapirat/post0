// What the launch site is called, wherever a person reads it
export const LAUNCHPAD_NAME = 'Launchcoco';

// The launch site has its own address, on the same servers as the app. Empty
// while the site is switched off. Only the server knows it
export const launchpadUrl = () => {
  const url = process.env.POST0_LAUNCHPAD_URL || '';
  // launchcoco.com:443 parses too, with launchcoco.com: as its protocol
  return /^https?:\/\//.test(url) && URL.canParse(url)
    ? new URL(url).origin
    : '';
};

// Where AI apps connect to the launch site. nginx serves the backend under /api
// on every address. Empty while the site is switched off
export const LAUNCHPAD_MCP_PATH = '/mcp-launchcoco';
export const launchpadMcpUrl = () =>
  launchpadUrl() && `${launchpadUrl()}/api${LAUNCHPAD_MCP_PATH}`;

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

// The bird of the logo, for the header and the badge
export const LAUNCHPAD_COCO = {
  viewBox: '176 180 650 690',
  paths: [
    [
      '#FCE9CF',
      'M242 452C188 473 174 580 214 666C324 908 678 899 789 651C831 560 819 442 767 427Z',
    ],
    [
      '#fff',
      'M486 190C401 198 329 246 285 324C239 405 238 506 282 540C301 554 290 557 368 514C395 499 383 496 463 541C512 568 514 569 519 566C521 565 557 537 613 494C647 466 638 468 689 482C719 491 716 491 732 474C757 448 762 433 755 397C732 269 612 177 486 190Z',
    ],
    [
      '#803D1D',
      'M801 475C796 488 746 539 729 547C723 550 721 549 671 535C656 531 651 530 650 531C649 532 638 540 625 550C589 578 583 583 546 611C515 635 521 635 486 616C452 598 428 585 408 574C387 562 394 561 338 589C281 616 286 615 274 605C238 576 203 541 198 528C195 519 192 534 192 563C191 689 293 809 424 835C619 875 805 737 815 547C816 513 807 461 801 475Z',
    ],
    [
      '#221B17',
      'M618 326C604 329 594 342 594 356C594 389 640 396 652 365C660 343 641 321 618 326ZM397 386C367 395 366 436 396 445C426 453 449 413 425 392C418 386 406 383 397 386Z',
    ],
    [
      '#FD6B02',
      'M526 376C495 382 465 400 465 412C465 429 521 469 535 462C547 455 576 403 576 388C576 376 553 370 526 376Z',
    ],
    [
      '#E69344',
      'M725 601C723 603 721 607 718 616C710 637 704 651 693 669C682 687 689 703 702 689C730 661 751 578 725 601ZM297 644C290 648 293 667 307 695C319 720 328 728 336 720C341 716 340 712 333 701C325 688 320 675 315 661C310 644 305 640 297 644ZM616 665C613 666 612 668 605 684C597 704 596 707 584 727C574 746 573 752 584 755C596 758 635 682 628 668C626 664 621 662 616 665ZM420 701C413 708 425 750 442 775C451 789 468 779 459 764C450 747 444 733 439 716C438 709 436 703 435 702C432 697 424 696 420 701Z',
    ],
  ],
};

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
  }" rx="16" fill="#D9F1FA" stroke="#1F343D" stroke-width="2"/><svg x="11" y="7" width="40" height="42" viewBox="${
    LAUNCHPAD_COCO.viewBox
  }">${LAUNCHPAD_COCO.paths
    .map(([fill, d]) => `<path fill="${fill}" d="${d}"/>`)
    .join(
      ''
    )}</svg><g fill="#1F343D" font-family="-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"><text x="60" y="22" font-size="12">${label}</text><text x="60" y="42" font-size="20" font-weight="800" textLength="120" lengthAdjust="spacingAndGlyphs">${LAUNCHPAD_NAME}</text></g></svg>`;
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
