// @ts-ignore — parse5 ships no types for its tokenizer
import Tokenizer from 'parse5/lib/tokenizer';
import { asText } from '@post0/nestjs-libraries/integrations/social/public-link';

const EXCERPT_LENGTH = 900;
const COUNTED_LENGTH = 60000;
const MAX_JSON_LD = 200000;

// A page is read in small pieces. Reading stops, with what was found so far,
// when it takes too long or a tag holds more attributes than any real one: the
// time a tag takes grows with the square of them.
const PIECE_LENGTH = 2048;
const MAX_ATTRIBUTES = 300;
const MAX_READING_MS = 1000;
const MAX_HEADING = 1000;

// What the tokenizer has to know about the tags whose content is not HTML
const RAW_TAGS = new Map([
  ['script', 'SCRIPT_DATA'],
  ['style', 'RAWTEXT'],
  ['iframe', 'RAWTEXT'],
  ['title', 'RCDATA'],
  ['textarea', 'RCDATA'],
]);
const HIDDEN_TAGS = [
  'script',
  'style',
  'iframe',
  'template',
  'svg',
  'textarea',
];
const FRAME_TAGS = ['nav', 'header', 'footer'];
const INLINE_TAGS =
  /^(a|abbr|b|bdi|cite|code|em|font|i|label|mark|q|s|small|span|strong|sub|sup|time|u|wbr)$/;

export type SitePage = {
  title: string | null;
  description: string | null;
  robots: string;
  // the address the page names as its official one, as it is written
  canonical: string;
  // the name, picture and icon the page gives itself, as they are written
  siteName: string | null;
  image: string;
  icon: string;
  headings: string[];
  types: string[];
  scripts: number;
  words: number;
  excerpt: string;
};

const decode = (body: Buffer, contentType: string | null) => {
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

const countWords = (text: string) => {
  let words = 0;
  // Thai, Japanese and Chinese put no spaces between words
  for (const part of new Intl.Segmenter(undefined, {
    granularity: 'word',
  }).segment(text.slice(0, COUNTED_LENGTH))) {
    words += part.isWordLike ? 1 : 0;
  }
  return words;
};

const jsonLdTypes = (json: string): string[] => {
  try {
    const data = JSON.parse(json);
    return [data]
      .flat()
      .flatMap((entry) => [entry, ...[entry?.['@graph'] ?? []].flat()])
      .flatMap((entry) => [entry?.['@type'] ?? []].flat())
      .flatMap((type) => asText(type, 40) ?? []);
  } catch {
    return [];
  }
};

// Reads the page as a crawler that does not run JavaScript gets it. It walks
// the tags one by one and builds no tree: a hostile page can make a tree grow
// far larger than the page itself.
export const readPage = (
  body: Buffer,
  contentType: string | null
): SitePage => {
  const tokenizer = new Tokenizer();
  const html = decode(body, contentType);
  const deadline = Date.now() + MAX_READING_MS;
  let at = 0;
  const nextToken = () => {
    let token = tokenizer.getNextToken();
    while (token.type === Tokenizer.HIBERNATION_TOKEN) {
      if (tokenizer.currentToken?.attrs?.length > MAX_ATTRIBUTES) {
        return undefined;
      }
      const piece = html.slice(at, at + PIECE_LENGTH);
      at += PIECE_LENGTH;
      tokenizer.write(piece, at >= html.length);
      token = tokenizer.getNextToken();
    }
    return token.type === Tokenizer.EOF_TOKEN || Date.now() > deadline
      ? undefined
      : token;
  };
  tokenizer.write('', false);

  const open = new Map<string, number>();
  const isIn = (...tags: string[]) => tags.some((tag) => open.get(tag));
  const all: string[] = [];
  const main: string[] = [];
  const types = new Set<string>();
  const headings: string[] = [];
  let title = '';
  let description = '';
  let robots = '';
  let canonical = '';
  let siteName = '';
  let image = '';
  let icon = '';
  let touchIcon = '';
  let heading = '';
  let jsonLd: string | undefined;
  let scripts = 0;

  for (let token = nextToken(); token; token = nextToken()) {
    if (token.type === Tokenizer.START_TAG_TOKEN) {
      const tag = token.tagName;
      const attribute = (name: string) =>
        token.attrs.find((attr: { name: string }) => attr.name === name)
          ?.value ?? '';

      if (RAW_TAGS.has(tag) && !isIn('svg')) {
        tokenizer.state = Tokenizer.MODE[RAW_TAGS.get(tag)];
      }
      if (!token.selfClosing) {
        open.set(tag, (open.get(tag) ?? 0) + 1);
      }
      if (tag === 'script') {
        const isJsonLd = /^application\/ld\+json/i.test(attribute('type'));
        jsonLd = isJsonLd ? '' : undefined;
        scripts += isJsonLd ? 0 : 1;
      } else if (tag === 'h1') {
        heading = '';
      } else if (tag === 'meta') {
        const name = attribute('name').toLowerCase();
        if (name === 'description') {
          description ||= attribute('content');
        } else if (['robots', 'googlebot', 'bingbot'].includes(name)) {
          robots += `,${attribute('content')}`;
        }
        const property = (attribute('property') || name).toLowerCase();
        if (property === 'og:site_name') {
          siteName ||= attribute('content');
        } else if (property === 'og:image') {
          image ||= attribute('content');
        }
      } else if (tag === 'link') {
        if (/(^|\s)canonical(\s|$)/i.test(attribute('rel'))) {
          canonical ||= attribute('href');
        } else if (/^apple-touch-icon/i.test(attribute('rel'))) {
          touchIcon ||= attribute('href');
        } else if (/(^|\s)icon(\s|$)/i.test(attribute('rel'))) {
          icon ||= attribute('href');
        }
      }
      if (!INLINE_TAGS.test(tag)) {
        all.push('\n');
        main.push('\n');
      }
    } else if (token.type === Tokenizer.END_TAG_TOKEN) {
      const tag = token.tagName;
      if (tag === 'script' && jsonLd !== undefined) {
        jsonLdTypes(jsonLd).forEach((type) => types.add(type));
        jsonLd = undefined;
      } else if (tag === 'h1' && heading) {
        headings.push(asText(heading) ?? '');
        heading = '';
      }
      open.set(tag, Math.max(0, (open.get(tag) ?? 0) - 1));
      const gap = INLINE_TAGS.test(tag) ? (tag === 'a' ? ' ' : '') : '\n';
      all.push(gap);
      main.push(gap);
    } else if (
      token.type === Tokenizer.CHARACTER_TOKEN ||
      token.type === Tokenizer.WHITESPACE_CHARACTER_TOKEN
    ) {
      if (isIn('title') && !isIn('svg')) {
        title += token.chars;
      } else if (jsonLd !== undefined && isIn('script')) {
        if (jsonLd.length < MAX_JSON_LD) {
          jsonLd += token.chars;
        }
      } else if (!isIn(...HIDDEN_TAGS)) {
        all.push(token.chars);
        if (!isIn(...FRAME_TAGS)) {
          main.push(token.chars);
        }
        if (isIn('h1') && heading.length < MAX_HEADING) {
          heading += token.chars;
        }
      }
    }
  }

  const tidy = (parts: string[]) =>
    parts
      .join('')
      .split('\n')
      .flatMap((line) => asText(line, COUNTED_LENGTH) ?? [])
      .join('\n');
  const text = tidy(all);
  const excerpt = tidy(main) || text;

  return {
    title: asText(title) ?? null,
    description: asText(description) ?? null,
    robots,
    canonical,
    siteName: asText(siteName) ?? null,
    image,
    icon: touchIcon || icon,
    headings: headings.filter(Boolean),
    types: [...types],
    scripts,
    words: countWords(text),
    excerpt:
      excerpt.length > EXCERPT_LENGTH
        ? `${excerpt
            .slice(0, EXCERPT_LENGTH)
            .replace(/\p{Surrogate}/gu, '')
            .trimEnd()}…`
        : excerpt,
  };
};
