import { post0Json, post0ServerCard } from '@post0/frontend/components/post0-site/post0-agents';

export const dynamic = 'force-dynamic';

// MCP Server Card (SEP-2127), listed in /.well-known/ai-catalog.json.
export function GET() {
  return post0Json(post0ServerCard(), 'application/mcp-server-card+json');
}
