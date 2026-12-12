import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  findLivePost0BlogPost,
  post0BlogIsLive,
  post0LiveBlogPosts,
} from './post0-blog';
import { POST0_BLOG_POSTS } from './posts';
import { Post0Markdown } from './post0-markdown';

const at = (iso: string) => new Date(iso);

describe('blog scheduling', () => {
  const first = [...POST0_BLOG_POSTS].sort((a, b) =>
    a.publishAt.localeCompare(b.publishAt)
  )[0];
  const last = [...POST0_BLOG_POSTS].sort((a, b) =>
    b.publishAt.localeCompare(a.publishAt)
  )[0];

  it('goes live exactly at publishAt, not a millisecond before', () => {
    const publish = at(first.publishAt).getTime();
    expect(post0BlogIsLive(first, new Date(publish - 1))).toBe(false);
    expect(post0BlogIsLive(first, new Date(publish))).toBe(true);
  });

  it('hides a scheduled post from the list and from its own URL', () => {
    const before = new Date(at(last.publishAt).getTime() - 1);
    expect(post0LiveBlogPosts(before).map((p) => p.slug)).not.toContain(
      last.slug
    );
    expect(findLivePost0BlogPost(last.slug, before)).toBeUndefined();
    expect(findLivePost0BlogPost(last.slug, at(last.publishAt))).toBe(last);
  });

  it('lists live posts newest first', () => {
    const live = post0LiveBlogPosts(at(last.publishAt));
    expect(live).toHaveLength(POST0_BLOG_POSTS.length);
    const dates = live.map((p) => p.publishAt);
    expect(dates).toEqual([...dates].sort().reverse());
  });
});

describe('blog content', () => {
  it('has unique, URL-safe slugs', () => {
    const slugs = POST0_BLOG_POSTS.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('uses UTC ISO publish dates and sane updatedOn dates', () => {
    for (const post of POST0_BLOG_POSTS) {
      expect(post.publishAt, post.slug).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?Z$/
      );
      expect(Number.isNaN(at(post.publishAt).getTime()), post.slug).toBe(false);
      if (post.updatedOn) {
        expect(post.updatedOn, post.slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(post.updatedOn >= post.publishAt.slice(0, 10), post.slug).toBe(
          true
        );
      }
    }
  });

  // A link to a post that publishes later 404s until that post goes live.
  it('only links to blog posts that are already live when the linking post publishes', () => {
    const bySlug = new Map(POST0_BLOG_POSTS.map((p) => [p.slug, p]));
    for (const post of POST0_BLOG_POSTS) {
      for (const [, slug] of post.body.matchAll(/\]\(\/blog\/([^)#?\s]+)/g)) {
        const target = bySlug.get(slug);
        expect(target, `${post.slug} links to missing /blog/${slug}`).toBeDefined();
        expect(
          target!.publishAt <= post.publishAt,
          `${post.slug} links to /blog/${slug}, which publishes later`
        ).toBe(true);
      }
    }
  });

  it('renders every post body without throwing', () => {
    for (const post of POST0_BLOG_POSTS) {
      expect(
        renderToStaticMarkup(<Post0Markdown source={post.body} />),
        post.slug
      ).not.toBe('');
    }
  });
});

describe('Post0Markdown', () => {
  it('skips a table made only of separator rows instead of crashing', () => {
    const html = renderToStaticMarkup(
      <Post0Markdown source={'Intro\n\n|---|---|\n\nOutro'} />
    );
    expect(html).toContain('Intro');
    expect(html).toContain('Outro');
    expect(html).not.toContain('<table');
  });
});
