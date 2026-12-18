// The shape the /inspirations endpoints return, and the filters the board
// sends back. The API contract is .scratch/inspiration-contract.md.
export type Inspiration = {
  id: string;
  url: string;
  // a provider identifier: instagram-standalone, tiktok or youtube
  platform: string;
  title: string | null;
  author: string | null;
  cover: string | null;
  note: string | null;
  usedAt: string | null;
  createdAt: string;
  channelIds: string[];
};

export type InspirationPage = { pages: number; results: Inspiration[] };

// What PUT /inspirations/:id takes. A key left out stays as it is.
export type InspirationPatch = {
  note?: string;
  channelIds?: string[];
  used?: boolean;
};

// The platforms a link can come from, in the order the filter shows them.
// These are brand names, so they are not translated.
export const PLATFORMS = [
  { identifier: 'instagram-standalone', label: 'Instagram' },
  { identifier: 'tiktok', label: 'TikTok' },
  { identifier: 'youtube', label: 'YouTube' },
] as const;

export const platformLabel = (identifier: string) =>
  PLATFORMS.find((platform) => platform.identifier === identifier)?.label ??
  identifier;

export type InspirationFilters = {
  platform: string | null;
  unused: boolean;
  channelId: string | null;
  search: string;
};

export const NO_FILTERS: InspirationFilters = {
  platform: null,
  unused: false,
  channelId: null,
  search: '',
};

export const isFiltered = (filters: InspirationFilters) =>
  filters.platform !== null ||
  filters.unused ||
  filters.channelId !== null ||
  filters.search !== '';

// Only http(s) links are opened or loaded from the saved data.
export const webUrl = (value: string | null): string | null => {
  if (!value) {
    return null;
  }
  try {
    const { protocol } = new URL(value);
    return protocol === 'https:' || protocol === 'http:' ? value : null;
  } catch {
    return null;
  }
};

// A shared link usually comes with other words ("Check this out https://..."),
// so the link is pulled out of what was pasted. A bare "instagram.com/p/x"
// gets https:// in front. Returns null when there is no link to take.
export const extractUrl = (text: string): string | null => {
  const trimmed = text.trim();
  const found = trimmed.match(/https?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)\]]/i);
  if (found) {
    return found[0];
  }
  return /^[^\s/]+\.[^\s/]+\/\S*$/.test(trimmed) ? `https://${trimmed}` : null;
};
