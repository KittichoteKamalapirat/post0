// Adapted from OpenSEO (MIT), Copyright (c) 2026 Ben Senescu, see OPENSEO-LICENSE
import { parse } from 'tldts';

export type Brand = { name: string; domain?: string; own: boolean };
export type BrandMatch = Brand & {
  mentioned: boolean;
  cited: boolean;
  firstMention: number | null;
};

// A link whose label is a number or its own host is a source marker, not text
const isSourceMarker = (label: string, url: string) => {
  const text = label.replace(/^\[|\]$/g, '').trim().toLowerCase();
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
const markdownToText = (markdown: string) =>
  markdown
    .replace(/!\[[^\]]{0,500}\]\([^)\s]{0,2000}\)/g, '')
    .replace(
      /\[((?:[^[\]]|\[[^\]]{0,100}\]){0,500})\]\((https?:\/\/[^)\s]{1,2000})\)/g,
      // Google writes a name and links it again: "Acme[Acme](url)"
      (_, label: string, url: string, offset: number, whole: string) =>
        isSourceMarker(label, url) || whole.endsWith(label, offset)
          ? ''
          : label
    )
    .replace(/\*\*|__|`/g, '')
    .replace(/^#{1,6}[ \t]+/gm, '')
    .replace(/^([ \t]*)[*+-][ \t]+/gm, '$1');

// "acme.com" is written "Acme". Only a registrable domain has such a name,
// "shop.acme.com" would give "shop"
const domainStem = (domain: string) => {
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

const nameParts = ({ name, domain }: Brand) => {
  const stem = domain && domainStem(domain);
  return [name, domain, stem && spellsDomain(name, domain, stem) && stem]
    .map((p) => plain((p || '').trim()))
    .filter((p) => p.length >= 2)
    .map((p) =>
      p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
    );
};

export const matchBrands = (
  answer: string,
  citations: { domain: string }[],
  brands: Brand[]
): BrandMatch[] => {
  // a name inside an address is not a mention
  const prose = plain(
    markdownToText(answer).replace(
      /(?:https?:\/\/|www\.)[^\s<>]+|[\p{L}\p{N}._%+-]{1,64}@[\p{L}\p{N}.-]{1,253}\.\p{L}{2,}/giu,
      (address) => ' '.repeat(address.length)
    )
  );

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
        citations.some(
          (c) =>
            c.domain === brand.domain || c.domain.endsWith(`.${brand.domain}`)
        ),
      firstMention: at >= 0 ? at : null,
    };
  });
};
