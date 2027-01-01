import type { Post0BlogPost } from '@post0/frontend/components/post0-site/blog/post0-blog.types';
import { POST0_BLOG_POSTS } from '@post0/frontend/components/post0-site/blog/posts';
import { POST0_HELD_BLOG_SLUGS } from '@post0/frontend/components/post0-site/blog/posts/held';

export type { Post0BlogPost };

// Every scheduling decision goes through these helpers, so a post never shows
// up anywhere before its publishAt time, or while it is on hold. POST0_BLOG_NOW (an ISO date) fakes the
// current time, to preview scheduled posts locally; never set it in production.
const post0BlogNow = () =>
  process.env.POST0_BLOG_NOW ? new Date(process.env.POST0_BLOG_NOW) : new Date();

export const post0BlogIsLive = (post: Post0BlogPost, now = post0BlogNow()) =>
  !POST0_HELD_BLOG_SLUGS.has(post.slug) &&
  new Date(post.publishAt).getTime() <= now.getTime();

export const post0BlogPublishedOn = (post: Post0BlogPost) =>
  post.publishAt.slice(0, 10);

// "Dec 2, 2026"
export const post0BlogPublishedLabel = (post: Post0BlogPost) =>
  new Date(`${post0BlogPublishedOn(post)}T00:00:00Z`).toLocaleDateString(
    'en-US',
    { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }
  );

// The platforms a post is about, read from its title, as PlatformIcon
// identifiers. A post about several platforms lists each of them.
const POST0_BLOG_PLATFORMS = [
  { identifier: 'tiktok', pattern: /tiktok/i },
  { identifier: 'instagram-standalone', pattern: /instagram|reels?\b/i },
  { identifier: 'youtube', pattern: /youtube|\bshorts\b/i },
  { identifier: 'facebook', pattern: /facebook/i },
  { identifier: 'threads', pattern: /\bthreads\b/i },
  { identifier: 'linkedin', pattern: /linkedin/i },
  // Case-sensitive so a lone capital X matches but the letter x in words does not.
  { identifier: 'x', pattern: /\bX\b|[Tt]witter|[Tt]weets?\b/ },
  { identifier: 'pinterest', pattern: /pinterest|\bpins?\b/i },
];

export const post0BlogPlatforms = (post: Post0BlogPost) =>
  POST0_BLOG_PLATFORMS.filter(({ pattern }) => pattern.test(post.title)).map(
    ({ identifier }) => identifier
  );

export const post0BlogUpdatedOn = (post: Post0BlogPost) =>
  post.updatedOn ?? post0BlogPublishedOn(post);

// Live posts, newest first.
export const post0LiveBlogPosts = (now = post0BlogNow()) =>
  POST0_BLOG_POSTS.filter((post) => post0BlogIsLive(post, now)).sort(
    (a, b) => b.publishAt.localeCompare(a.publishAt)
  );

export const findLivePost0BlogPost = (slug: string, now = post0BlogNow()) => {
  const post = POST0_BLOG_POSTS.find((item) => item.slug === slug);
  return post && post0BlogIsLive(post, now) ? post : undefined;
};

export const post0BlogImagePath = (post: Post0BlogPost) => `/og/${post.slug}.png`;
