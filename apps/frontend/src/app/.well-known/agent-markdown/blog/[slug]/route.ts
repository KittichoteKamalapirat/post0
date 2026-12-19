import {
  post0BlogPostMarkdown,
  post0Markdown,
} from '@post0/frontend/components/post0-site/post0-agents';
import { findLivePost0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog';

export const dynamic = 'force-dynamic';

// /blog/<slug> as Markdown; src/proxy.ts rewrites here for
// Accept: text/markdown. Scheduled posts stay hidden until publishAt.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const post = findLivePost0BlogPost((await params).slug);
  if (!post) return post0Markdown('# Not found\n', 404);
  return post0Markdown(post0BlogPostMarkdown(post));
}
