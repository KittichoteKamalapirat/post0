import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  findLivePost0BlogPost,
  post0BlogIsLive,
  post0LiveBlogPosts,
} from './post0-blog';
import { POST0_BLOG_POSTS } from './posts';
import { POST0_HELD_BLOG_SLUGS } from './posts/held';
import { Post0Markdown } from './post0-markdown';

const at = (iso: string) => new Date(iso);

const scheduled = POST0_BLOG_POSTS.filter(
  (post) => !POST0_HELD_BLOG_SLUGS.has(post.slug)
);

describe('blog scheduling', () => {
  const first = [...scheduled].sort((a, b) =>
    a.publishAt.localeCompare(b.publishAt)
  )[0];
  const last = [...scheduled].sort((a, b) =>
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
    expect(live).toHaveLength(scheduled.length);
    const dates = live.map((p) => p.publishAt);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('keeps a post on hold hidden after its publish date', () => {
    const later = at('2100-01-01T00:00:00Z');
    const live = post0LiveBlogPosts(later).map((p) => p.slug);
    for (const slug of POST0_HELD_BLOG_SLUGS) {
      expect(POST0_BLOG_POSTS.some((p) => p.slug === slug), slug).toBe(true);
      expect(live).not.toContain(slug);
      expect(findLivePost0BlogPost(slug, later), slug).toBeUndefined();
    }
  });

  it('never links from a live post to a post on hold', () => {
    for (const post of scheduled) {
      for (const [, slug] of post.body.matchAll(/\]\(\/blog\/([^)#?\s]+)/g)) {
        expect(
          POST0_HELD_BLOG_SLUGS.has(slug),
          `${post.slug} links to held /blog/${slug}`
        ).toBe(false);
      }
    }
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

  it('renders a picture with its alt text and size', () => {
    const html = renderToStaticMarkup(
      <Post0Markdown source={'Intro\n![A list](/post0/blog/a.webp 1079x950)\nOutro'} />
    );
    expect(html).toContain('alt="A list"');
    expect(html).toContain('width="1079"');
    expect(html).toContain('<p');
    expect(html).not.toContain('![');
  });

  it('treats a picture line without a size as text instead of looping', () => {
    const html = renderToStaticMarkup(
      <Post0Markdown source={'![A list](/post0/blog/a.webp)\n\nOutro'} />
    );
    expect(html).not.toContain('<img');
    expect(html).toContain('Outro');
  });

  it('keeps the numbers of a list that continues after a heading', () => {
    const html = renderToStaticMarkup(
      <Post0Markdown source={'1. One\n2. Two\n\n## Next\n\n3. Three'} />
    );
    expect(html).toContain('<ol start="3"');
  });
});
