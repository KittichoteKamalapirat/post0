import { DataforseoService } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { FoundConversation } from '@post0/nestjs-libraries/listening/listening.source.interface';
import { WebSearch } from '@post0/nestjs-libraries/listening/sources/web-search.source';

const UNITED_STATES = 2840;
// Following Google's redirect links to the real pages takes up to a minute
const TIMEOUT_MS = 120000;
// Google's own "past week" filter
const PAST_WEEK = '&tbs=qdr:w';

export class DataforseoWebSearch implements WebSearch {
  constructor(private _dataforseoService: DataforseoService) {}

  isEnabled() {
    return this._dataforseoService.enabled();
  }

  async search(
    query: string,
    sites: string[],
    limit: number
  ): Promise<FoundConversation[]> {
    const { result } = await this._dataforseoService.post(
      '/v3/serp/google/organic/live/advanced',
      {
        // DataForSEO decodes %-escapes in keywords
        keyword: `${query.replace(/%/g, '%25').replace(/\+/g, '%2B')} ${sites
          .map((site) => `site:${site}`)
          .join(' OR ')}`,
        location_code: UNITED_STATES,
        language_code: 'en',
        depth: limit,
        search_param: PAST_WEEK,
        // without it a result can be a google.com/goto link, not the page
        resolve_goto_urls: true,
      },
      { timeout: TIMEOUT_MS }
    );

    const items = result?.[0]?.items;
    // a search with nothing to show comes back without a list
    if (items == null) {
      return [];
    }
    if (!Array.isArray(items)) {
      throw new Error('DataForSEO answered without results');
    }

    return items
      .filter((item) => item?.type === 'organic')
      .map(({ url, title, description }) => ({
        url,
        title,
        snippet: description,
      }));
  }
}
