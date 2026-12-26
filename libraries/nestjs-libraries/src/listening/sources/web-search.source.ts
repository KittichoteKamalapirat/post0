import {
  asText,
  isHostOn,
  isPlainWebUrl,
} from '@post0/nestjs-libraries/integrations/social/public-link';
import {
  FoundConversation,
  ListeningSource,
} from '@post0/nestjs-libraries/listening/listening.source.interface';

export interface WebSearch {
  isEnabled(): boolean;
  // Pages of the last week on these sites. Throws on any failure.
  search(
    query: string,
    sites: string[],
    limit: number
  ): Promise<FoundConversation[]>;
}

// Never X or YouTube, their terms forbid reading them this way
const SITES = ['reddit.com', 'quora.com'];
// Both sites answer on several hosts with the same page
const SAME_SITE = /^(?:(?:www|old|new|np|m|amp)\.)?(reddit|quora)\.com$/;
const MAX_RESULTS = 10;
// A longer address would not fit the unique index
const MAX_URL_LENGTH = 2048;

const pageAddress = (value: string) => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }

  if (!isPlainWebUrl(url) || !isHostOn(url, SITES)) {
    return undefined;
  }

  const host = url.hostname.replace(SAME_SITE, 'www.$1.com');
  const address = `https://${host}${url.pathname.replace(/\/+$/, '')}`;
  return address.length <= MAX_URL_LENGTH ? address : undefined;
};

// Postgres text cannot hold a NUL
const line = (value: unknown, max: number) =>
  asText(typeof value === 'string' ? value.split('\0').join('') : value, max);

export class WebSearchSource implements ListeningSource {
  identifier = 'web';
  name = 'Reddit and Quora';

  constructor(private _search: WebSearch) {}

  isEnabled() {
    return this._search.isEnabled();
  }

  async search(question: string) {
    const results = await this._search.search(question, SITES, MAX_RESULTS);

    return results.flatMap(({ url, title, snippet }) => {
      const address = pageAddress(url);
      return address
        ? [
            {
              url: address,
              title: line(title, 300) ?? address,
              snippet: line(snippet, 500) ?? '',
            },
          ]
        : [];
    });
  }
}
