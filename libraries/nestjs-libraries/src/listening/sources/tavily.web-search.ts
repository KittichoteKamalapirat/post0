import { FoundConversation } from '@post0/nestjs-libraries/listening/listening.source.interface';
import { WebSearch } from '@post0/nestjs-libraries/listening/sources/web-search.source';

const TIMEOUT_MS = 15000;

// A plain fetch and not @langchain/tavily: that tool catches every failure, so
// a dead key would look like a day with nothing new
export class TavilyWebSearch implements WebSearch {
  isEnabled() {
    return !!process.env.TAVILY_API_KEY;
  }

  async search(
    query: string,
    sites: string[],
    limit: number
  ): Promise<FoundConversation[]> {
    const response = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${process.env.TAVILY_API_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        query,
        include_domains: sites,
        time_range: 'week',
        max_results: limit,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Tavily answered ${response.status}`);
    }

    const { results } = await response.json();
    if (!Array.isArray(results)) {
      throw new Error('Tavily answered without results');
    }

    return results.map(({ url, title, content }) => ({
      url,
      title,
      snippet: content,
    }));
  }
}
