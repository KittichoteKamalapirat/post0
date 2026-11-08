import { post0ChatGptOAuthMetadata } from '@gitroom/frontend/lib/post0-chatgpt-oauth-metadata';

export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(post0ChatGptOAuthMetadata().authorizationServer, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}

export function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
    },
  });
}
