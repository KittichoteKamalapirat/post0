import { describe, expect, it } from 'vitest';
import { POST0_PLATFORM_PAGES } from '@post0/frontend/components/post0-site/post0-platforms';
import { POST0_BLOG_POSTS } from '@post0/frontend/components/post0-site/blog/posts';

describe('platform schedule pages', () => {
  it('has unique, URL-safe slugs', () => {
    const slugs = POST0_PLATFORM_PAGES.map((item) => item.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('only links to blog posts that exist', () => {
    const blogSlugs = new Set(POST0_BLOG_POSTS.map((post) => post.slug));
    for (const item of POST0_PLATFORM_PAGES) {
      for (const link of item.related) {
        if (!link.href.startsWith('/blog/')) continue;
        expect(blogSlugs.has(link.href.slice('/blog/'.length)), `${item.slug} -> ${link.href}`).toBe(true);
      }
    }
  });
});
