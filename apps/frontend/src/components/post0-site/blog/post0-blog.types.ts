import type { Post0Faq } from '@post0/frontend/components/post0-site/post0-site.config';

// One blog post. Posts are scheduled: a post is hidden everywhere (404, not in
// the blog index, sitemap or /llms.txt) until `publishAt` has passed, so a
// whole calendar can be merged at once and go live on its own dates. Posts
// listed in posts/held.ts stay hidden whatever their date.
export type Post0BlogPost = {
  slug: string;
  title: string;
  // Meta description, about 150 characters.
  description: string;
  // Main search query the post answers (for planning; not rendered).
  keyword: string;
  // ISO date-time in UTC, e.g. '2026-11-09T14:00:00Z'.
  publishAt: string;
  // YYYY-MM-DD of the last real content change. Defaults to the publish date.
  updatedOn?: string;
  // 2–3 sentences that answer the question on their own.
  answer: string;
  // Short line under the headline on the share image.
  shareLine: string;
  // Body in a small Markdown subset; see post0-markdown.tsx.
  body: string;
  faq?: Post0Faq[];
  sources?: { label: string; url: string }[];
};
