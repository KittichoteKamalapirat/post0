// @ts-ignore — parse5 ships no types for its tokenizer
import Tokenizer from 'parse5/lib/tokenizer';
import {
  asText,
  isPlainWebUrl,
} from '@post0/nestjs-libraries/integrations/social/public-link';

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
  // some of the page, or of its links, was left unread
  linksCut?: boolean;
};

export type SeoAuditPageFacts = {
  // where the address led
  finalUrl: string;
  // redirects followed
  hops: number;
  // null: it never answered
  status: number | null;
  // loop: back to an address it passed. redirects: more than we follow.
  // robots: not opened, its robots.txt could not be read
  failure?: 'timeout' | 'unreachable' | 'loop' | 'redirects' | 'robots';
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

// "slow down", or too much to do to answer: it says nothing about the page
export const isBusy = (status: number | null) =>
  status === 429 || status === 503;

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

// The same guards as readPage in site-check: a hostile page is read in small
// pieces, and reading stops when it takes too long or a tag holds too much
const PIECE_LENGTH = 2048;
const MAX_ATTRIBUTES = 300;
const MAX_READING_MS = 1000;
const MAX_HREFS = 5000;

// the tags whose content is not HTML
const RAW_TAGS = new Map([
  ['script', 'SCRIPT_DATA'],
  ['style', 'RAWTEXT'],
  ['iframe', 'RAWTEXT'],
  ['title', 'RCDATA'],
  ['textarea', 'RCDATA'],
]);

// The text of a page, in the encoding its header or else the page itself names,
// as readPage in site-check reads it
export const decodePage = (body: Buffer, contentType: string | null) => {
  const charset =
    /charset=["']?([\w-]+)/i.exec(contentType ?? '')?.[1] ??
    /<meta[^>]{0,200}charset=["']?([\w-]+)/i.exec(
      body.subarray(0, 2048).toString('latin1')
    )?.[1];
  try {
    return new TextDecoder(charset ?? 'utf-8').decode(body);
  } catch {
    return body.toString('utf8');
  }
};

// What readPage does not tell and an audit needs: the links, the pictures with
// no alt text and the language
export const readLinks = (html: string) => {
  const tokenizer = new Tokenizer();
  const deadline = Date.now() + MAX_READING_MS;
  let at = 0;
  let cut = false;
  const nextToken = () => {
    let token = tokenizer.getNextToken();
    while (token.type === Tokenizer.HIBERNATION_TOKEN) {
      if (tokenizer.currentToken?.attrs?.length > MAX_ATTRIBUTES) {
        cut = true;
        return undefined;
      }
      const piece = html.slice(at, at + PIECE_LENGTH);
      at += PIECE_LENGTH;
      tokenizer.write(piece, at >= html.length);
      token = tokenizer.getNextToken();
    }
    if (token.type === Tokenizer.EOF_TOKEN) {
      return undefined;
    }
    cut ||= Date.now() > deadline;
    return cut ? undefined : token;
  };
  tokenizer.write('', false);

  const hrefs: string[] = [];
  let base = '';
  let lang = '';
  let imagesWithoutAlt = 0;
  // neither is shown to anyone who runs no script
  let template = 0;
  let noscript = 0;
  let svg = 0;
  // readPage counts no heading where the only words are the alt text of a
  // picture, as with a logo
  let heading: { text: boolean; picture: boolean } | undefined;
  let pictureHeadings = 0;

  for (let token = nextToken(); token; token = nextToken()) {
    const tag = token.tagName;
    const step = tag === 'template' || tag === 'noscript' || tag === 'svg';
    if (token.type === Tokenizer.END_TAG_TOKEN && step) {
      if (tag === 'template') template = Math.max(0, template - 1);
      if (tag === 'noscript') noscript = Math.max(0, noscript - 1);
      if (tag === 'svg') svg = Math.max(0, svg - 1);
    }
    if (token.type === Tokenizer.END_TAG_TOKEN && tag === 'h1' && heading) {
      pictureHeadings += !heading.text && heading.picture ? 1 : 0;
      heading = undefined;
    }
    if (token.type === Tokenizer.CHARACTER_TOKEN && heading) {
      heading.text ||= !template && !svg && !!token.chars.trim();
    }
    if (token.type !== Tokenizer.START_TAG_TOKEN) {
      continue;
    }
    const attribute = (name: string): string | undefined =>
      token.attrs.find((attr: { name: string }) => attr.name === name)?.value;

    if (RAW_TAGS.has(tag) && !svg) {
      tokenizer.state = Tokenizer.MODE[RAW_TAGS.get(tag)];
    }
    if (step && !token.selfClosing) {
      if (tag === 'template') template += 1;
      if (tag === 'noscript') noscript += 1;
      if (tag === 'svg') svg += 1;
    }
    if (template || svg) {
      continue;
    }
    if (tag === 'html') {
      lang ||= asText(attribute('lang'), 40) ?? '';
    } else if (tag === 'base') {
      base ||= attribute('href') ?? '';
    } else if (tag === 'a' || tag === 'area') {
      const href = attribute('href');
      if (href !== undefined) {
        if (hrefs.length < MAX_HREFS) {
          hrefs.push(href.trim());
        } else {
          cut = true;
        }
      }
    } else if (tag === 'h1') {
      heading = { text: false, picture: false };
    } else if (tag === 'img' && !noscript) {
      const alt = attribute('alt');
      if (alt === undefined) {
        imagesWithoutAlt += 1;
      } else if (heading && alt.trim()) {
        heading.picture = true;
      }
    }
  }
  return { hrefs, base, lang, imagesWithoutAlt, pictureHeadings, cut };
};
