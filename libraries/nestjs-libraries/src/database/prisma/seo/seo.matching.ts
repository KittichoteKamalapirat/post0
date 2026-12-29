// Adapted from OpenSEO (MIT), Copyright (c) 2026 Ben Senescu, see OPENSEO-LICENSE
import { uniqBy, sortBy } from 'lodash';
import { parse } from 'tldts';

export type Brand = { name: string; domain?: string; own: boolean };
export type BrandMatch = Brand & {
  mentioned: boolean;
  cited: boolean;
  firstMention: number | null;
};

const MAX_OTHER_BRANDS = 15;
// each name is searched for in the answer while the server waits
export const MAX_MODEL_NAMES = 50;
const MAX_OTHER_NAME = 80;

// A link whose label is a number or its own host is a source marker, not text
const isSourceMarker = (label: string, url: string) => {
  const text = label
    .replace(/^\[|\]$/g, '')
    .trim()
    .toLowerCase();
  if (/^\d+$/.test(text)) {
    return true;
  }
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return text.replace(/^www\./, '') === host;
  } catch {
    return false;
  }
};

// The provider's text is not ours to trust: the bounded repeats in this file, and
// [ \t] where \s would run over blank lines, keep it from holding up the server
export const markdownToText = (markdown: string) =>
  markdown
    .replace(/!\[[^\]]{0,500}\]\([^)\s]{0,2000}\)/g, '')
    .replace(
      /\[((?:[^[\]]|\[[^\]]{0,100}\]){0,500})\]\((https?:\/\/[^)\s]{1,2000})\)/g,
      // Google writes a name and links it again: "Acme[Acme](url)"
      (_, label: string, url: string, offset: number, whole: string) =>
        isSourceMarker(label, url) || whole.endsWith(label, offset) ? '' : label
    )
    .replace(/\*\*|__|`/g, '')
    .replace(/^#{1,6}[ \t]+/gm, '')
    // a rule between sections, with the blank line after it
    .replace(/^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*\n+/gm, '')
    .replace(/^([ \t]*)[*+-][ \t]+/gm, '$1')
    // Markdown may put a backslash before any punctuation: "1\.", "2026\:"
    .replace(/\\([!-/:-@[-`{-~])/g, '$1');

// "acme.com" is written "Acme". Only a registrable domain has such a name,
// "shop.acme.com" would give "shop"
export const domainStem = (domain: string) => {
  const parsed = parse(domain);
  return parsed.hostname === parsed.domain ? parsed.domainWithoutSuffix : null;
};

// one spelling for accents and apostrophes, keeping every character's place
const plain = (text: string) =>
  text.normalize('NFC').replace(/[\u2018\u2019]/g, "'");

const letters = (text: string) =>
  text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// The first label of a domain is often an ordinary word, "coffee.com". It names
// the brand only when the customer's name for it says the same
const spellsDomain = (name: string, domain: string, stem: string) =>
  name.trim().toLowerCase() === domain || letters(name) === letters(stem);

// the ways a brand can be written
const spellings = ({ name, domain }: Brand) => {
  const stem = domain && domainStem(domain);
  return [name, domain, stem && spellsDomain(name, domain, stem) && stem]
    .map((p) => plain((p || '').trim()))
    .filter((p) => p.length >= 2);
};

const nameParts = (brand: Brand) =>
  spellings(brand).map((p) =>
    p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
  );

// the domain itself or one of its subdomains
export const onSite = (host: string, domain: string) =>
  host === domain || host.endsWith(`.${domain}`);

// what the answer says, where names are looked for
export const answerProse = (answer: string) =>
  // a name inside an address is not a mention
  plain(
    markdownToText(answer).replace(
      /(?:https?:\/\/|www\.)[^\s<>]+|[\p{L}\p{N}._%+-]{1,64}@[\p{L}\p{N}.-]{1,253}\.\p{L}{2,}/giu,
      (address) => ' '.repeat(address.length)
    )
  );

export const matchBrands = (
  answer: string,
  citations: { domain: string }[],
  brands: Brand[]
): BrandMatch[] => {
  const prose = answerProse(answer);

  return brands.map((brand) => {
    const names = nameParts(brand);
    const at = names.length
      ? prose.search(
          new RegExp(
            `(?<![\\p{L}\\p{M}\\p{N}_])(?:${names.join(
              '|'
            )})(?![\\p{L}\\p{M}\\p{N}_])`,
            'iu'
          )
        )
      : -1;

    return {
      name: brand.name,
      domain: brand.domain,
      own: brand.own,
      mentioned: at >= 0,
      cited:
        !!brand.domain &&
        citations.some((c) => onSite(c.domain, brand.domain as string)),
      firstMention: at >= 0 ? at : null,
    };
  });
};

// one key for a name however it is accented, spaced or punctuated. Only Latin
// accents go: in other scripts the marks tell names apart
export const brandKey = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, '');

const words = (name: string) => name.split(/\s+/).map(brandKey).filter(Boolean);

// whether one name begins with the whole words of the other
const begins = (name: string[], start: string[]) =>
  start.length > 0 && start.every((word, index) => word === name[index]);

// The names come from a model and are not trusted: one stays only if the answer
// says it and it is not a brand we already follow. "Blue Bottle" is Blue Bottle
// Coffee, so a shorter or longer form of a known name is left out too, and so is
// the "acme" of acme.com
export const otherBrands = (
  answer: string,
  names: unknown[],
  known: Brand[]
): string[] => {
  const ours = new Set(
    known
      .flatMap((brand) => [
        ...spellings(brand),
        (brand.domain && domainStem(brand.domain)) || '',
      ])
      .map(brandKey)
  );
  const ourWords = known.map((brand) => words(brand.name));
  const isOurs = (name: string) =>
    ours.has(brandKey(name)) ||
    ourWords.some(
      (mine) => begins(mine, words(name)) || begins(words(name), mine)
    );
  const listed = names
    .slice(0, MAX_MODEL_NAMES)
    .map((name) => (typeof name === 'string' ? name.trim() : ''))
    .filter(
      (name) =>
        name.length <= MAX_OTHER_NAME && !!brandKey(name) && !isOurs(name)
    )
    .map((name) => ({ name, own: false }));
  const said = matchBrands(answer, [], listed).filter((p) => p.mentioned);

  return sortBy(
    uniqBy(said, (p) => brandKey(p.name)),
    'firstMention'
  )
    .slice(0, MAX_OTHER_BRANDS)
    .map((p) => p.name);
};
