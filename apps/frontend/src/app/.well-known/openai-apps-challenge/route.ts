// OpenAI's plugin submission verifies the MCP domain by fetching this path on
// the site root (it ignores the MCP URL's path), so it has to be served here
// and not only by the backend under /api. Same variable the backend uses.
export const dynamic = 'force-dynamic';

export const GET = () => {
  const token = process.env.OPENAI_APP_CHALLANGE?.trim();
  if (!token) {
    return new Response('Not found', { status: 404 });
  }

  return new Response(token, {
    headers: { 'Content-Type': 'text/plain' },
  });
};
