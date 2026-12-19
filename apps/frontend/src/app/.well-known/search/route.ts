import type { NextRequest } from 'next/server';
import { post0Search } from '@post0/frontend/components/post0-site/post0-agents';

export const dynamic = 'force-dynamic';

// Search for Agents: GET /.well-known/search?q=... returns matching public
// pages as Markdown, so agents need not crawl the site.
export function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get('q')?.trim() || '';
  const results = post0Search(query);
  const body = [
    '# Search results',
    '',
    query ? `Query: ${query}` : 'Add ?q=your+query to search.',
    '',
    ...(results.length
      ? results.map((item) => `- [${item.title}](${item.url}): ${item.summary}`)
      : query
      ? ['No matching pages.']
      : []),
    '',
  ].join('\n');
  return new Response(body, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Accept-Query': 'q',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300',
      Vary: 'Accept',
    },
  });
}
