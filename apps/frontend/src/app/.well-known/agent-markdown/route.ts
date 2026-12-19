import { post0AgentUrls } from '@post0/frontend/components/post0-site/post0-agent-urls';
import { post0LlmsText } from '@post0/frontend/components/post0-site/post0-llms';

export const dynamic = 'force-dynamic';

// The homepage as Markdown. src/proxy.ts rewrites "/" here when a request
// asks for Accept: text/markdown (Markdown for Agents).
export function GET() {
  const { search } = post0AgentUrls();
  const frontMatter = `---
agent:
  instructions: "Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown."
  endpoint: "${search}?q={query}"
  method: "GET"
---

`;
  return new Response(frontMatter + post0LlmsText(), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      Vary: 'Accept',
    },
  });
}
