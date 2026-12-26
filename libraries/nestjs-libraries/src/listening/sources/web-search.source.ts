import { uniqBy } from 'lodash';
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

// Never X or YouTube, this product may not scrape them
const SITES = ['reddit.com', 'quora.com'];
// Both sites answer on several hosts with the same page
const SAME_SITE = /^(?:(?:www|old|new|np|m|amp)\.)?(reddit|quora)\.com$/;
const MAX_RESULTS = 10;
// A longer address would not fit the unique index
const MAX_URL_LENGTH = 2048;
// Reddit gives every comment its own address, all one conversation with its
// thread. "comment" and "_" stand before a comment's id, they are not a title.
const THREAD = /^\/r\/[^/]+\/comments\/[^/]+(?:\/(?!(?:comment|_)\/)[^/]+)?/;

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
  const path = url.pathname.replace(/\/+$/, '');
  const thread = isHostOn(url, ['reddit.com']) && THREAD.exec(path)?.[0];
  const address = `https://${host}${thread || path}`;
  return address.length <= MAX_URL_LENGTH ? address : undefined;
};

export class WebSearchSource implements ListeningSource {
  identifier = 'web';
  name = 'Reddit and Quora';

  constructor(private _searches: WebSearch[]) {}

  isEnabled() {
    return this._searches.some((search) => search.isEnabled());
  }

  async search(question: string) {
    const results = await this._searches
      .find((search) => search.isEnabled())
      .search(question, SITES, MAX_RESULTS);

    const conversations = results.flatMap(({ url, title, snippet }) => {
      const address = pageAddress(url);
      return address
        ? [
            {
              url: address,
              title: asText(title, 300) ?? address,
              snippet: asText(snippet, 500) ?? '',
            },
          ]
        : [];
    });

    return uniqBy(conversations, 'url');
  }
}
