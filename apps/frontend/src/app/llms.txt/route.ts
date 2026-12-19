import { post0LlmsText } from '@post0/frontend/components/post0-site/post0-llms';

// Regenerated hourly so scheduled blog posts appear once they go live.
export const revalidate = 3600;

export function GET() {
  return new Response(post0LlmsText(), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
