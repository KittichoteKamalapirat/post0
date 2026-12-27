import type { MetadataRoute } from 'next';
import {
  POST0_PUBLIC_PAGES,
  POST0_SITE,
} from '@post0/frontend/components/post0-site/post0-site.config';
import { POST0_GUIDES } from '@post0/frontend/components/post0-site/post0-guides';
import { POST0_COMPARISONS } from '@post0/frontend/components/post0-site/post0-comparisons';
import {
  ASSISTANTS_CHECKED_ON,
  POST0_ASSISTANTS,
} from '@post0/frontend/components/post0-site/post0-assistants';
import {
  POST0_BEST_TIME_PLATFORMS,
  BEST_TIME_PLATFORMS_CHECKED_ON,
  post0LiveTools,
} from '@post0/frontend/components/post0-site/post0-tools';
import { POST0_CROSS_POSTS } from '@post0/frontend/components/post0-site/post0-cross-post';
import { POST0_PLATFORM_PAGES } from '@post0/frontend/components/post0-site/post0-platforms';
import {
  post0BlogUpdatedOn,
  post0LiveBlogPosts,
} from '@post0/frontend/components/post0-site/blog/post0-blog';

// Regenerated hourly so scheduled blog posts join the sitemap once they go
// live.
export const revalidate = 3600;

// Public marketing pages only. Every path here must also be public in
// src/proxy.ts, or crawlers get redirected to the sign-in page.
export default function sitemap(): MetadataRoute.Sitemap {
  const url = (path: string) => `${POST0_SITE.url}${path === '/' ? '' : path}`;
  return [
    ...POST0_PUBLIC_PAGES.map((page) => ({
      url: url(page.path),
      changeFrequency: 'weekly' as const,
      priority: page.path === '/' ? 1 : 0.7,
    })),
    ...POST0_GUIDES.map((guide) => ({
      url: url(`/guides/${guide.slug}`),
      lastModified: guide.updatedOn,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
    ...POST0_COMPARISONS.map((item) => ({
      url: url(`/compare/${item.slug}`),
      lastModified: item.checkedOn,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
    ...post0LiveTools().map((tool) => ({
      url: url(`/tools/${tool.slug}`),
      lastModified: tool.updatedOn,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
    ...POST0_BEST_TIME_PLATFORMS.map((item) => ({
      url: url(`/tools/best-time-to-post/${item.slug}`),
      lastModified: BEST_TIME_PLATFORMS_CHECKED_ON,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
    ...POST0_CROSS_POSTS.map((item) => ({
      url: url(`/cross-post/${item.slug}`),
      lastModified: item.updatedOn,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
    ...POST0_ASSISTANTS.map((item) => ({
      url: url(`/mcp/${item.slug}`),
      lastModified: ASSISTANTS_CHECKED_ON,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
    ...POST0_PLATFORM_PAGES.map((item) => ({
      url: url(`/schedule/${item.slug}`),
      lastModified: item.updatedOn,
      changeFrequency: 'monthly' as const,
      priority: 0.9,
    })),
    ...post0LiveBlogPosts().map((post) => ({
      url: url(`/blog/${post.slug}`),
      lastModified: post0BlogUpdatedOn(post),
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    })),
  ];
}
