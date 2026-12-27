import { isPlainWebUrl } from '@post0/nestjs-libraries/integrations/social/public-link';

// What a full site audit keeps about each address it asked for

const MAX_ADDRESS_LENGTH = 1000;
// words added to a link to follow a visitor, they do not change the page
const TRACKING = /^(utm_[a-z]+|fbclid|gclid|msclkid|mc_cid|mc_eid|ref)$/i;

export type SeoAuditContent = {
  title: string;
  description: string;
  // main headings that say something
  headings: number;
  words: number;
  // the address the page names as its official one, '' for none
  canonical: string;
  noindex: boolean;
  imagesWithoutAlt: number;
  lang: string;
  // links to the same website
  links: string[];
};

export type SeoAuditPageFacts = {
  // where the address led
  finalUrl: string;
  // redirects followed
  hops: number;
  // null: it never answered
  status: number | null;
  failure?: 'timeout' | 'unreachable' | 'loop';
  // another row already holds what is at finalUrl
  alias?: boolean;
  // for a page that loaded
  content?: SeoAuditContent;
};

// One spelling for an address: no fragment, no tracking words, the query in
// order and otherwise as it was written. Undefined for what is never asked for
export const auditUrl = (raw: string, base?: string | URL) => {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return undefined;
  }
  if (!isPlainWebUrl(url)) {
    return undefined;
  }
  url.hash = '';
  url.search = url.search
    .slice(1)
    .split('&')
    .filter((part) => part && !TRACKING.test(part.split('=')[0]))
    .sort()
    .join('&');
  return url.href.length > MAX_ADDRESS_LENGTH ? undefined : url;
};

const bareHost = (url: URL) => url.hostname.replace(/^www\./, '');

export const isSameSite = (url: URL, site: URL) =>
  bareHost(url) === bareHost(site);

// http or https, with or without www and a closing slash: one page
export const pageKey = (address: string) => {
  const url = auditUrl(address);
  return url
    ? `${bareHost(url)}${url.pathname.replace(/\/$/, '')}${url.search}`
    : address;
};
