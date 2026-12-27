import { parse } from 'parse5';
import type { Agent } from 'undici';
import { getSsrfSafeDispatcher } from '@post0/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';

// Reading what a platform shows publicly about a link, without a login. The
// lookups say who they are and never pass for a browser or a crawler.
const LINK_LOOKUP_USER_AGENT =
  'Post0LinkPreview/1.0 (+https://post0.ai)';
const LINK_LOOKUP_TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 5;
const MAX_JSON_BYTES = 64 * 1024;
const MAX_TEXT_LENGTH = 300;

type PublicResponse = {
  status: number;
  headers: Headers;
  body: Buffer;
};

// One deadline for a whole lookup: redirects and metadata share it
export const linkLookupSignal = () =>
  AbortSignal.timeout(LINK_LOOKUP_TIMEOUT_MS);

// Plain web links only: no other schemes, ports or embedded credentials
export const isPlainWebUrl = (url: URL) =>
  (url.protocol === 'https:' || url.protocol === 'http:') &&
  !url.port &&
  !url.username &&
  !url.password;

// The host is the domain itself or one of its subdomains, never a lookalike
export const isHostOn = (url: URL, domains: string[]) =>
  domains.some(
    (domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`)
  );

// Single line, trimmed and cut to a length a card can show
export const asText = (value: unknown, max = MAX_TEXT_LENGTH) => {
  if (typeof value !== 'string') {
    return undefined;
  }

  // The database refuses a NUL and half of an emoji, which a cut can leave
  const text = value
    .split('\0')
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .replace(/\p{Surrogate}/gu, '');
  return text || undefined;
};

// A cover address counts only as a plain https link on the platform's own
// image hosts
export const coverOn = (
  value: unknown,
  domains: string[],
  expires: boolean
): { url: string; expires: boolean } | undefined => {
  const address = asText(value, 2048);
  if (!address) {
    return undefined;
  }

  try {
    const url = new URL(address);
    return url.protocol === 'https:' &&
      isPlainWebUrl(url) &&
      isHostOn(url, domains)
      ? { url: url.href, expires }
      : undefined;
  } catch {
    return undefined;
  }
};

const readCapped = async (response: Response, maxBytes: number) => {
  const reader = response.body?.getReader();
  if (!reader) {
    return Buffer.alloc(0);
  }

  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < maxBytes) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel().catch(() => undefined);

  return Buffer.concat(chunks).subarray(0, maxBytes);
};

// A GET that never follows a redirect by itself and reads at most `maxBytes`
// of the body. Undefined when the request fails or runs out of time.
export async function readPublicUrl(
  url: string | URL,
  options: {
    signal: AbortSignal;
    maxBytes: number;
    accept?: string;
    userAgent?: string;
    dispatcher?: Agent;
  }
): Promise<PublicResponse | undefined> {
  try {
    const response = await fetch(url, {
      redirect: 'manual',
      signal: options.signal,
      headers: {
        'user-agent': options.userAgent ?? LINK_LOOKUP_USER_AGENT,
        accept: options.accept ?? '*/*',
      },
      dispatcher: options.dispatcher ?? getSsrfSafeDispatcher(),
    } as RequestInit);

    return {
      status: response.status,
      headers: response.headers,
      body: await readCapped(response, options.maxBytes),
    };
  } catch {
    return undefined;
  }
}

export async function readPublicJson(
  url: string,
  signal: AbortSignal
): Promise<Record<string, unknown> | undefined> {
  const response = await readPublicUrl(url, {
    signal,
    maxBytes: MAX_JSON_BYTES,
    accept: 'application/json',
  });
  if (response?.status !== 200) {
    return undefined;
  }

  try {
    const json = JSON.parse(response.body.toString('utf8'));
    return json && typeof json === 'object' && !Array.isArray(json)
      ? json
      : undefined;
  } catch {
    return undefined;
  }
}

// Follows the redirects of a short link. Every step has to stay on the
// platform (`accepts`), so a short link cannot lead anywhere else.
export async function followRedirects(
  start: URL,
  accepts: (url: URL) => boolean,
  signal: AbortSignal
): Promise<URL | undefined> {
  let current = start;

  for (let hop = 0; hop < MAX_REDIRECTS; hop++) {
    const response = await readPublicUrl(current, { signal, maxBytes: 0 });
    if (!response) {
      return undefined;
    }
    if (response.status < 300 || response.status >= 400) {
      return current;
    }

    const location = response.headers.get('location');
    let next: URL;
    try {
      next = new URL(location ?? '', current);
    } catch {
      return undefined;
    }
    if (next.protocol !== 'https:' || !isPlainWebUrl(next) || !accepts(next)) {
      return undefined;
    }
    current = next;
  }

  return undefined;
}

// The first value of each <meta property|name content> of a page
export function readMetaTags(html: string) {
  const tags = new Map<string, string>();

  const visit = (node: any) => {
    if (node.nodeName === 'meta') {
      const attribute = (name: string) =>
        node.attrs?.find((a: { name: string }) => a.name === name)?.value;
      const key = attribute('property') ?? attribute('name');
      const content = attribute('content');
      if (key && content !== undefined && !tags.has(key)) {
        tags.set(key, content);
      }
    }
    node.childNodes?.forEach(visit);
  };
  visit(parse(html));

  return tags;
}
