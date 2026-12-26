import {
  post0SharePhoto,
  post0ShareImageResponse,
} from '@post0/frontend/components/post0-site/post0-share-image';
import { post0Art, post0PageArt } from '@post0/frontend/components/post0-site/post0-art';
import { findLivePost0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog';

// Share image for each blog post at /og/<slug>.png. Like the post itself, it
// 404s until the post's publish time. Allowlisted for signed-out visitors in
// src/proxy.ts.
export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> }
) {
  const { file } = await params;
  const post = file.endsWith('.png')
    ? findLivePost0BlogPost(file.slice(0, -4))
    : undefined;
  if (!post) return new Response('Not found', { status: 404 });

  const art = post0PageArt(`/blog/${post.slug}`) ?? post0Art('og/blog');
  const response = post0ShareImageResponse({
    headline: post.title,
    subline: post.shareLine,
    photo: art && (await post0SharePhoto(art.src)),
  });
  response.headers.set('Cache-Control', 'public, max-age=86400');
  return response;
}
