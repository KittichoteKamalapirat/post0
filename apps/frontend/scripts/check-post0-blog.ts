import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { POST0_BLOG_POSTS } from '../src/components/post0-site/blog/posts';
import { POST0_HELD_BLOG_SLUGS } from '../src/components/post0-site/blog/posts/held';
import {
  findLivePost0BlogPost,
  post0LiveBlogPosts,
} from '../src/components/post0-site/blog/post0-blog';

// Run from the repository root with:
// pnpm exec tsx --tsconfig apps/frontend/tsconfig.json apps/frontend/scripts/check-post0-blog.ts
const appRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../src/app'
);
const posts = new Map(POST0_BLOG_POSTS.map((post) => [post.slug, post]));
assert.equal(posts.size, POST0_BLOG_POSTS.length, 'Blog slugs must be unique');
assert.equal(
  new Set(POST0_BLOG_POSTS.map((post) => post.keyword.toLowerCase())).size,
  posts.size,
  'Review duplicate primary keywords for overlapping search intent'
);
let internalLinks = 0;
let tables = 0;
for (const post of posts.values()) {
  assert.match(post.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  for (const field of [
    'title',
    'description',
    'keyword',
    'answer',
    'shareLine',
    'body',
  ] as const) {
    assert(post[field].trim(), `${post.slug}: missing ${field}`);
  }
  const publishTime = Date.parse(post.publishAt);
  assert(Number.isFinite(publishTime), `${post.slug}: invalid publishAt`);
  const before = new Date(publishTime - 1);
  const at = new Date(publishTime);
  const held = POST0_HELD_BLOG_SLUGS.has(post.slug);
  assert(
    !findLivePost0BlogPost(post.slug, before),
    `${post.slug}: visible early`
  );
  assert.equal(
    !!findLivePost0BlogPost(post.slug, at),
    !held,
    `${post.slug}: ${held ? 'visible while on hold' : 'not visible on time'}`
  );
  assert(!post0LiveBlogPosts(before).some((item) => item.slug === post.slug));
  assert.equal(
    post0LiveBlogPosts(at).some((item) => item.slug === post.slug),
    !held
  );

  assert(
    !/^# |^#{4}|^```|^!\[/m.test(post.body),
    `${post.slug}: unsupported Markdown`
  );
  const headings = [...post.body.matchAll(/^## (.+)$/gm)].map((match) =>
    match[1]
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  );
  assert.equal(
    headings.length,
    new Set(headings).size,
    `${post.slug}: duplicate heading anchors`
  );
  for (const table of post.body.matchAll(/(?:^\|.*\|\n?)+/gm)) {
    const rows = table[0].trim().split('\n');
    const columns = rows[0].split('|').length;
    assert(
      rows.every((row) => row.split('|').length === columns),
      `${post.slug}: uneven table`
    );
    tables++;
  }
  for (const match of post.body.matchAll(/\]\((\/[^)\s]+)\)/g)) {
    const href = match[1].split('#')[0];
    internalLinks++;
    if (href.startsWith('/blog/')) {
      const target = posts.get(href.slice(6));
      assert(target, `${post.slug}: missing ${href}`);
      assert(
        Date.parse(target.publishAt) <= publishTime,
        `${post.slug}: links to future ${href}`
      );
    } else {
      assert(
        existsSync(path.join(appRoot, '(app)', href, 'page.tsx')) ||
          existsSync(path.join(appRoot, href, 'page.tsx')),
        `${post.slug}: missing route ${href}`
      );
    }
  }
  for (const source of post.sources ?? []) {
    assert.equal(
      new URL(source.url).protocol,
      'https:',
      `${post.slug}: invalid source URL`
    );
    assert(source.label.trim());
  }
  for (const item of post.faq ?? []) {
    assert(
      item.question.trim() && item.answer.trim(),
      `${post.slug}: empty FAQ`
    );
  }
}
console.log(
  `Validated ${posts.size} posts, ${internalLinks} internal links, ${tables} tables, and every publication boundary.`
);
