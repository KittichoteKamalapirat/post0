# Post0 SEO and AEO plan

Research date: 2026-11-06 (OpenSEO / DataForSEO, US market). Full write-up with competitor deep dives: <https://claude.ai/artifact/9tSQGC26TejzFXJreHXkzG>. Audience: [post0-icp.md](../product/post0-icp.md).

## Baseline

| Site | Ranked keywords | Referring domains | Main traffic sources |
| --- | ---: | ---: | --- |
| post0.ai | 6 (all brand noise, best #30) | 0 | none |
| buffer.com | ~61,300 | not checked | Glossary, best-time-to-post data studies, size guides |
| postiz.com | ~7,700 | not checked | ~125 free tools, ~220 comparison pages, agent pages |
| post-bridge.com | ~4,650 | 542 | Free tools, creator-question blog posts, MCP directory links |
| shortsync.app | ~715 | not checked | Video cross-posting how-tos cited in AI Overviews |

## What works (ranked)

1. Answer-first how-to guides on creator questions (AI Overview citations).
2. Free tools with no signup, video-specific for us.
3. Honest comparison and alternative pages with dated pricing tables.
4. AI agent / MCP directory listings and `llms.txt` (backlinks + AI answers).
5. Original data studies (later, once we have post volume).

Avoid: self-scored comparison tables, inconsistent facts across pages, off-topic viral tools, chasing "social media scheduler" before we have authority.

## Phases

1. **Foundation** (done in this PR): sitemap, robots Sitemap line, `llms.txt`, JSON-LD, Open Graph, pricing and FAQ pages, one source of truth for site facts.
2. **Niche content hub**: cornerstone "post one video to TikTok, Instagram and YouTube at the same time", platform spec guides (Reels size 5,400/mo KD 6; Shorts length 2,400/mo KD 7; TikTok size 1,600/mo KD 9), scheduling how-tos, 6 curated `/cross-post/<from>-to-<to>` pages.
3. **Free tools**: video spec checker, safe-zone overlay, caption + hashtag generator, best time to post.
4. **Comparisons**: vs Post Bridge, Buffer, Postiz, Repurpose.io, ShortSync, Later.
5. **Links and AI visibility**: MCP directories, `/chatgpt` and `/claude` pages, Product Hunt, AlternativeTo, Reddit answers, roundup outreach.

## Rules for every public page

- First paragraph answers the page's question in 2 to 3 sentences.
- Facts (platforms, limits, prices) come from `post0-site.config.ts`, never retyped.
- Show a date on anything with prices or platform specs.
- Add the page to `apps/frontend/src/app/sitemap.ts` and, if it is public, to the public path list in `apps/frontend/src/proxy.ts`.

## Homepage title constraint

TikTok app review requires the homepage `<title>` to be exactly "Post0". Keep it until review no longer needs it, then change it to "Post0: Post one video to TikTok, Reels and Shorts". Every other page can use descriptive titles.

## Measure

Monthly: post0.ai ranked keywords and referring domains in OpenSEO, Google Search Console clicks per page, Bing Webmaster Tools (feeds ChatGPT search).

## Blog (scheduled posts)

- Posts live in `apps/frontend/src/components/post0-site/blog/posts/`, one file each, listed in `posts/index.ts` in publishing order.
- Each post has a `publishAt` (UTC). Until then the post, its share image (`/og/<slug>.png`), and its entries in `/blog`, `sitemap.xml` and `/llms.txt` are hidden. No redeploy is needed for a post to go live; the sitemap and llms.txt refresh hourly.
- Preview scheduled posts locally with `POST0_BLOG_NOW=2027-02-01T00:00:00Z` on the dev server. Never set it in production.
- Bodies use a small Markdown subset (see `post0-markdown.tsx`). Only link to posts that publish earlier than the current one.
- Facts must come from an official source listed in `sources`. Where platforms publish no number (safe zones, best times), say so and give a rule of thumb.
- The first calendar (30 posts: 6 published 2026-11-08, then Mon/Wed/Fri from 2026-11-09 to 2027-01-06) was picked from OpenSEO keyword data: niche, low-difficulty questions from solo short-video creators.
