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

// The provider's text is not ours to trust: the bounded repeats in this file
// keep a long run of brackets or letters from holding up the server
const markdownToText = (markdown: string) =>
  markdown
    .replace(/!\[[^\]]{0,500}\]\([^)\s]*\)/g, '')
    .replace(
      /\[((?:[^[\]]|\[[^\]]{0,100}\]){0,500})\]\((https?:\/\/[^)\s]+)\)/g,
      // Google writes a name and links it again: "Acme[Acme](url)"
      (_, label: string, url: string, offset: number, whole: string) =>
        isSourceMarker(label, url) || whole.endsWith(label, offset)
          ? ''
          : label
    )
    .replace(/\*\*|__|`/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^(\s*)[*+-]\s+/gm, '$1');

// "acme.com" is written "Acme". Only a registrable domain has such a name,
// "shop.acme.com" would give "shop"
const domainStem = (domain: string) => {
  const parsed = parse(domain);
  return parsed.hostname === parsed.domain ? parsed.domainWithoutSuffix : null;
};

const nameParts = ({ name, domain }: Brand) =>
  [name, domain, domain && domainStem(domain)]
    .map((p) => (p || '').trim().normalize('NFC'))
    .filter((p) => p.length >= 2)
    .map((p) =>
      p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
    );

export const matchBrands = (
  answer: string,
  citations: { domain: string }[],
  brands: Brand[]
): BrandMatch[] => {
  // a name inside an address is not a mention
  const prose = markdownToText(answer)
    .replace(
      /(?:https?:\/\/|www\.)[^\s<>]+|[\p{L}\p{N}._%+-]{1,64}@[\p{L}\p{N}.-]{1,253}\.\p{L}{2,}/giu,
      (address) => ' '.repeat(address.length)
    )
    .normalize('NFC');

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
