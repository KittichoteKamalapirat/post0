import type { Post0BlogPost } from '@gitroom/frontend/components/post0-site/blog/post0-blog.types';
import { POST0_BLOG_POSTS } from '@gitroom/frontend/components/post0-site/blog/posts';

export type { Post0BlogPost };

// Every scheduling decision goes through these helpers, so a post never shows
// up anywhere before its publishAt time. POST0_BLOG_NOW (an ISO date) fakes the
// current time, to preview scheduled posts locally; never set it in production.
const post0BlogNow = () =>
  process.env.POST0_BLOG_NOW ? new Date(process.env.POST0_BLOG_NOW) : new Date();

export const post0BlogIsLive = (post: Post0BlogPost, now = post0BlogNow()) =>
  new Date(post.publishAt).getTime() <= now.getTime();

export const post0BlogPublishedOn = (post: Post0BlogPost) =>
  post.publishAt.slice(0, 10);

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
