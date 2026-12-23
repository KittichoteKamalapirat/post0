import type { Metadata } from 'next';
import {
  POST0_CORE_PLATFORMS,
  POST0_EXTRA_PLATFORMS,
  POST0_FAQ,
  POST0_FREE,
  POST0_PRO_PLANS,
  POST0_SITE,
  type Post0Faq,
} from '@post0/frontend/components/post0-site/post0-site.config';

const organizationId = `${POST0_SITE.url}/#organization`;

export const post0OrganizationSchema = {
  '@type': 'Organization',
  '@id': organizationId,
  name: POST0_SITE.name,
  url: POST0_SITE.url,
  logo: `${POST0_SITE.url}/post0/logo.svg`,
  email: POST0_SITE.email,
  founder: { '@type': 'Person', name: POST0_SITE.founder.name },
  sameAs: [
    ...(POST0_SITE.appStoreUrl ? [POST0_SITE.appStoreUrl] : []),
    POST0_SITE.sourceUrl,
  ],
};

export const post0WebsiteSchema = {
  '@type': 'WebSite',
  '@id': `${POST0_SITE.url}/#website`,
  name: POST0_SITE.name,
  url: POST0_SITE.url,
  publisher: { '@id': organizationId },
};

export const post0SoftwareSchema = {
  '@type': 'SoftwareApplication',
  '@id': `${POST0_SITE.url}/#app`,
  name: POST0_SITE.name,
  url: POST0_SITE.url,
  description: POST0_SITE.description,
  applicationCategory: 'SocialNetworkingApplication',
  operatingSystem: 'Web, iOS',
  featureList: [
    `Post one video to ${POST0_CORE_PLATFORMS.join(', ')}`,
    `Also publish to ${POST0_EXTRA_PLATFORMS.join(', ')}`,
    'Publish image and video Pins on the web or through MCP where Pinterest is enabled',
    'Publish now or schedule for later',
    'Per-platform settings and per-platform results',
    'Official OAuth sign-in, no social passwords',
    'Post from ChatGPT, Claude and other AI assistants over MCP',
  ],
  publisher: { '@id': organizationId },
  offers: [
    {
      '@type': 'Offer',
      name: `Free: ${POST0_FREE.videosPerMonth} videos a month`,
      price: '0',
      priceCurrency: 'USD',
    },
    // Pro is only purchasable once the iPhone app is on the App Store; don't
    // advertise offers nobody can buy yet.
    ...(POST0_SITE.appStoreUrl ? POST0_PRO_PLANS : []).map((plan) => ({
      '@type': 'Offer',
      name: `Post0 Pro ${plan.label}`,
      price: plan.priceValue.toFixed(2),
      priceCurrency: 'USD',
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        price: plan.priceValue.toFixed(2),
        priceCurrency: 'USD',
        billingDuration: { month: 'P1M', year: 'P1Y' }[
          plan.period
        ],
      },
    })),
  ],
};

// Only for questions whose answers are visible on the same page.
export const post0FaqPageSchema = (items: Post0Faq[]) => ({
  '@type': 'FAQPage',
  mainEntity: items.map((item) => ({
    '@type': 'Question',
    name: item.question,
    acceptedAnswer: { '@type': 'Answer', text: item.answer },
  })),
});

export const post0FaqSchema = post0FaqPageSchema(POST0_FAQ);

export const post0Graph = (...nodes: object[]) => ({
  '@context': 'https://schema.org',
  '@graph': nodes,
});

// Default share image, rendered by src/app/og.png/route.tsx.
const post0DefaultImage = {
  url: '/og.png',
  alt: `${POST0_SITE.name}: ${POST0_SITE.tagline}`,
};

// Shared metadata for public marketing pages: absolute URLs, canonical, and
// Open Graph / Twitter cards. `title` is used as-is (no template).
export const post0PageMetadata = ({
  title,
  description,
  path,
  image = post0DefaultImage,
  article,
}: {
  title: string;
  description: string;
  path: string;
  image?: { url: string; alt: string };
  // Blog posts: marks the page as an article with its dates.
  article?: { publishedTime: string; modifiedTime: string };
}): Metadata => ({
  metadataBase: new URL(POST0_SITE.url),
  title,
  description,
  alternates: { canonical: path },
  openGraph: {
    ...(article ? { type: 'article', ...article } : { type: 'website' }),
    siteName: POST0_SITE.name,
    url: path,
    title,
    description,
    locale: 'en_US',
    images: [{ ...image, width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: [image.url],
  },
});
