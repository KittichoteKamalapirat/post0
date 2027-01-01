import { createHash } from 'crypto';
import {
  POST0_FAQ,
  POST0_PUBLIC_PAGES,
  POST0_SITE,
} from '@post0/frontend/components/post0-site/post0-site.config';
import {
  post0AgentUrls,
  post0Origin,
} from '@post0/frontend/components/post0-site/post0-agent-urls';
import { POST0_GUIDES } from '@post0/frontend/components/post0-site/post0-guides';
import { POST0_COMPARISONS } from '@post0/frontend/components/post0-site/post0-comparisons';
import { POST0_ASSISTANTS } from '@post0/frontend/components/post0-site/post0-assistants';
import {
  POST0_BEST_TIME_PLATFORMS,
  post0LiveTools,
} from '@post0/frontend/components/post0-site/post0-tools';
import { POST0_CROSS_POSTS } from '@post0/frontend/components/post0-site/post0-cross-post';
import { POST0_PLATFORM_PAGES } from '@post0/frontend/components/post0-site/post0-platforms';
import {
  post0BlogPublishedOn,
  post0BlogUpdatedOn,
  post0LiveBlogPosts,
  type Post0BlogPost,
} from '@post0/frontend/components/post0-site/blog/post0-blog';

export const post0Host = () => new URL(post0Origin()).host;

const jsonHeaders = (contentType: string) => ({
  'Content-Type': contentType,
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'public, max-age=3600',
});

export const post0Json = (body: unknown, contentType = 'application/json') =>
  new Response(JSON.stringify(body, null, 2), {
    headers: jsonHeaders(contentType),
  });

// SEP-2127 MCP Server Card.
export const post0ServerCard = () => ({
  $schema:
    'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
  name: 'ai.post0/post0',
  version: '1.0.0',
  title: POST0_SITE.name,
  description:
    'Upload videos and photos, then publish or schedule them to your social accounts.',
  websiteUrl: post0Origin(),
  remotes: [{ type: 'streamable-http', url: post0AgentUrls().mcp }],
});

// RFC 9727 API catalog.
export const post0ApiCatalog = () => {
  const urls = post0AgentUrls();
  return {
    linkset: [
      {
        anchor: urls.mcp,
        'service-desc': [
          { href: urls.serverCard, type: 'application/mcp-server-card+json' },
        ],
        'service-doc': [{ href: urls.mcpSetup, type: 'text/html' }],
      },
      {
        anchor: urls.search,
        'service-doc': [{ href: urls.llms, type: 'text/plain' }],
      },
    ],
  };
};

export const post0SkillMarkdown = () => {
  const urls = post0AgentUrls();
  return `---
name: post0-mcp
description: Publish or schedule a video or photo post to TikTok, Instagram, YouTube and other social accounts through the Post0 MCP server.
---

# Post to social accounts with Post0

Post0 publishes one video or photo post to several of the user's own social
accounts (${POST0_SITE.name} supports TikTok, Instagram, YouTube, Facebook,
Threads, LinkedIn, X and Pinterest), now or at a scheduled time.

## Connect

- MCP server (streamable HTTP): ${urls.mcp}
- Sign-in: OAuth 2.1 with PKCE and dynamic client registration. The client
  discovers the authorization server from the server's 401 response.
- Setup for each assistant: ${urls.mcpSetup}

## Use

1. List the user's channels first; only post to channels the user names.
2. Get an upload URL, upload the media, then create the post with a caption
   for each channel.
3. Confirm the time zone before scheduling. Show the user the captions before
   publishing.
4. Report the result for each channel; a post can succeed on one platform and
   fail on another.

## Limits

Post0 is free for a limited number of videos a month and never asks for
social passwords. Facts: ${urls.llms}
`;
};

const sha256 = (text: string) =>
  `sha256:${createHash('sha256').update(text).digest('hex')}`;

// Agent Skills Discovery v0.2.0 index.
export const post0SkillsIndex = () => ({
  $schema: 'https://schemas.agentskills.io/discovery/0.2.0/schema.json',
  skills: [
    {
      name: 'post0-mcp',
      type: 'skill-md',
      description:
        'Publish or schedule a video or photo post to several social accounts through the Post0 MCP server.',
      url: post0AgentUrls().skill,
      digest: sha256(post0SkillMarkdown()),
    },
  ],
});

// ARD / AI Catalog manifest.
export const post0AiCatalog = () => {
  const urls = post0AgentUrls();
  const name = post0Host();
  return {
    specVersion: '0.9',
    host: { displayName: POST0_SITE.name, identifier: `did:web:${name}` },
    entries: [
      {
        identifier: `urn:air:${name}:post0:mcp`,
        displayName: 'Post0 MCP server',
        type: 'application/mcp-server-card+json',
        url: urls.serverCard,
        representativeQueries: [
          'post this video to TikTok, Instagram and YouTube',
          'schedule a Reel for tomorrow at 6 pm',
          'list my connected social channels',
        ],
      },
      {
        identifier: `urn:air:${name}:post0:skills`,
        displayName: 'Post0 agent skills',
        type: 'application/json',
        url: urls.skills,
        representativeQueries: [
          'how do I publish to social media from an agent',
          'cross-post a short video',
        ],
      },
      {
        identifier: `urn:air:${name}:post0:api-catalog`,
        displayName: 'Post0 API catalog',
        type: 'application/linkset+json',
        url: urls.apiCatalog,
        representativeQueries: [
          'Post0 API',
          'social media scheduling API',
        ],
      },
    ],
  };
};

type Post0SearchEntry = { title: string; url: string; summary: string };

// Every public page with a one-line summary, for /.well-known/search.
export const post0SearchIndex = (): Post0SearchEntry[] => {
  const url = (path: string) => `${post0Origin()}${path === '/' ? '' : path}`;
  return [
    ...POST0_PUBLIC_PAGES.map((page) => ({
      title: page.label,
      url: url(page.path),
      summary: page.path === '/' ? POST0_SITE.description : page.label,
    })),
    ...POST0_GUIDES.map((item) => ({
      title: item.title,
      url: url(`/guides/${item.slug}`),
      summary: item.summary,
    })),
    ...post0LiveTools().map((item) => ({
      title: item.title,
      url: url(`/tools/${item.slug}`),
      summary: item.summary,
    })),
    ...POST0_BEST_TIME_PLATFORMS.map((item) => ({
      title: item.title,
      url: url(`/tools/best-time-to-post/${item.slug}`),
      summary: item.description,
    })),
    ...POST0_COMPARISONS.map((item) => ({
      title: `Post0 vs ${item.name}`,
      url: url(`/compare/${item.slug}`),
      summary: item.answer,
    })),
    ...POST0_ASSISTANTS.map((item) => ({
      title: item.title,
      url: url(`/mcp/${item.slug}`),
      summary: item.answer,
    })),
    ...POST0_PLATFORM_PAGES.map((item) => ({
      title: item.title,
      url: url(`/schedule/${item.slug}`),
      summary: item.answer,
    })),
    ...POST0_CROSS_POSTS.map((item) => ({
      title: item.title,
      url: url(`/cross-post/${item.slug}`),
      summary: item.answer,
    })),
    ...post0LiveBlogPosts().map((post) => ({
      title: post.title,
      url: url(`/blog/${post.slug}`),
      summary: post.answer,
    })),
    ...POST0_FAQ.map((item) => ({
      title: item.question,
      url: url('/faq'),
      summary: item.answer,
    })),
  ];
};

export const post0Search = (query: string, limit = 10) => {
  const words = query.toLowerCase().split(/\W+/).filter(Boolean);
  if (!words.length) return [];
  return post0SearchIndex()
    .map((entry) => {
      const title = entry.title.toLowerCase();
      const text = `${title} ${entry.summary.toLowerCase()}`;
      const score = words.reduce(
        (sum, word) =>
          sum + (title.includes(word) ? 3 : 0) + (text.includes(word) ? 1 : 0),
        0
      );
      return { entry, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.entry);
};

const markdownHeaders = {
  'Content-Type': 'text/markdown; charset=utf-8',
  Vary: 'Accept',
};

export const post0Markdown = (body: string, status = 200) =>
  new Response(body, { status, headers: markdownHeaders });

// Root-relative links ("/blog/x") become absolute so the Markdown stands on
// its own outside the site.
const absoluteLinks = (markdown: string) =>
  markdown.replace(/\]\(\//g, `](${post0Origin()}/`);

const frontMatter = (fields: Record<string, string>) =>
  `---\n${Object.entries(fields)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join('\n')}\n---\n\n`;

export const post0BlogIndexMarkdown = () => {
  const posts = post0LiveBlogPosts();
  return `${frontMatter({
    title: 'Post0 Blog',
    url: `${post0Origin()}/blog`,
  })}# Post0 Blog

Answers for creators who post short video to TikTok, Instagram Reels and YouTube Shorts.

${posts
  .map(
    (post) =>
      `- [${post.title}](${post0Origin()}/blog/${post.slug}) (${post0BlogPublishedOn(
        post
      )}): ${post.answer}`
  )
  .join('\n')}
`;
};

export const post0BlogPostMarkdown = (post: Post0BlogPost) => {
  const faq = post.faq?.length
    ? `\n\n## FAQ\n\n${post.faq
        .map((item) => `### ${item.question}\n\n${item.answer}`)
        .join('\n\n')}`
    : '';
  const sources = post.sources?.length
    ? `\n\n## Sources\n\n${post.sources
        .map((item) => `- [${item.label}](${item.url})`)
        .join('\n')}`
    : '';
  // Picture lines carry a size that only post0-markdown.tsx understands.
  const body = post.body
    .trim()
    .replace(/^(!\[[^\]]+\]\(\S+) \d+x\d+\)$/gm, '$1)');
  return `${frontMatter({
    title: post.title,
    description: post.description,
    url: `${post0Origin()}/blog/${post.slug}`,
    published: post0BlogPublishedOn(post),
    updated: post0BlogUpdatedOn(post),
  })}# ${post.title}

${post.answer}

${absoluteLinks(body)}${absoluteLinks(faq)}${sources}
`;
};
