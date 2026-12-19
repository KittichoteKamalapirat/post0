import { post0SkillMarkdown } from '@post0/frontend/components/post0-site/post0-agents';

export const dynamic = 'force-dynamic';

export function GET() {
  return new Response(post0SkillMarkdown(), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
