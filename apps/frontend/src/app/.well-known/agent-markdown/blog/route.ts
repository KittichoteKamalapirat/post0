import {
  post0BlogIndexMarkdown,
  post0Markdown,
} from '@post0/frontend/components/post0-site/post0-agents';

export const dynamic = 'force-dynamic';

// /blog as Markdown; src/proxy.ts rewrites here for Accept: text/markdown.
export function GET() {
  return post0Markdown(post0BlogIndexMarkdown());
}
