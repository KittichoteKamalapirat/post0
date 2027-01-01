import { NextRequest } from 'next/server';
import { isLaunchpadHost } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

// OpenAI's plugin submission verifies the MCP domain by fetching this path on
// the site root (it ignores the MCP URL's path), so it has to be served here
// and not only by the backend under /api. Same variable the backend uses.
// The launch site is a plugin of its own, with a token of its own.
export const dynamic = 'force-dynamic';

export const GET = (request: NextRequest) => {
  const token = (
    isLaunchpadHost(request.headers.get('host'))
      ? process.env.POST0_LAUNCHPAD_OPENAI_CHALLENGE
      : process.env.OPENAI_APP_CHALLANGE
  )?.trim();
  if (!token) {
    return new Response('Not found', { status: 404 });
  }

  return new Response(token, {
    headers: { 'Content-Type': 'text/plain' },
  });
};
