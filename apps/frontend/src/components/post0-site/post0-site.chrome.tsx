import { getSiteAccount } from './site-account';
import { Post0Badges } from './post0-badges';
import { Post0WebMcp } from './post0-webmcp';
import Image from 'next/image';
import Link from 'next/link';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';
import { POST0_COMPARISONS } from '@post0/frontend/components/post0-site/post0-comparisons';
import { POST0_GUIDES } from '@post0/frontend/components/post0-site/post0-guides';
import { POST0_ASSISTANTS } from '@post0/frontend/components/post0-site/post0-assistants';
import { post0LiveTools } from '@post0/frontend/components/post0-site/post0-tools';
import { POST0_PLATFORM_PAGES } from '@post0/frontend/components/post0-site/post0-platforms';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';

const navLinks = [
  { href: '/guides', label: 'Guides' },
  { href: '/blog', label: 'Blog' },
  { href: '/compare', label: 'Compare' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/faq', label: 'FAQ' },
];

// One button shape for the whole site, the same pill as the sign-in pages.
const siteButton = 'inline-flex h-[46px] px-6 text-sm';
export const post0PrimaryButton = `${siteButton} ${pillPrimaryClassName}`;
export const post0SecondaryButton = `${siteButton} ${pillOutlineClassName}`;

// Phones also get the pages that only the footer links to on desktop.
const phoneMenuLinks = [
  ...navLinks,
  { href: '/tools', label: 'Free tools' },
  { href: '/mcp', label: 'MCP' },
  { href: POST0_SITE.sourceUrl, label: 'Source code' },
];

export const Post0SiteHeader = async () => {
  const account = await getSiteAccount();
  return (
    <header className="relative px-6 py-5 md:px-12">
      <Post0WebMcp />
      <nav className="mx-auto flex max-w-6xl items-center justify-between">
        <Link href="/" className="flex items-center gap-2">
          <Image
            src="/logo.svg"
            alt="Post0 logo"
            width={32}
            height={32}
            className="h-8 w-8"
            priority
          />
          <span className="text-lg font-semibold">{POST0_SITE.name}</span>
        </Link>
        <div className="hidden items-center gap-6 text-sm font-medium text-[#625f58] lg:flex">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="hover:text-[#151515]"
            >
              {link.label}
            </Link>
          ))}
          <a
            href={POST0_SITE.sourceUrl}
            aria-label="Post0 source code on GitHub"
            className="flex items-center gap-1.5 hover:text-[#151515]"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
            </svg>
            Source
          </a>
        </div>
        <div className="flex items-center gap-2">
          {account ? (
            <>
              <Link
                href={account.dashboard}
                className={`inline-flex h-10 px-3 text-sm sm:px-5 ${pillPrimaryClassName}`}
              >
                Dashboard
              </Link>
              <Link
                href="/profile"
                aria-label="My profile"
                className="hidden h-9 w-9 items-center justify-center rounded-full bg-[#f4f1ea] text-sm font-semibold min-[370px]:inline-flex"
              >
                {account.initial}
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/auth/login"
                className="inline-flex h-10 items-center px-1 text-sm font-medium sm:px-3"
              >
                Sign in
              </Link>
              <Link
                href="/auth"
                className={`hidden h-10 px-5 text-sm sm:inline-flex ${pillPrimaryClassName}`}
              >
                Get started
              </Link>
            </>
          )}
          {/* A native <details> menu: works in this server component with no JS */}
          <details className="group lg:hidden">
            <summary
              aria-label="Menu"
              className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full border border-[#e5dfd5] bg-white [&::-webkit-details-marker]:hidden"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path
                  className="group-open:hidden"
                  d="M4 7h16M4 12h16M4 17h16"
                />
                <path
                  className="hidden group-open:block"
                  d="M6 6l12 12M18 6 6 18"
                />
              </svg>
            </summary>
            <div className="absolute inset-x-4 top-[72px] z-50 rounded-[16px] border border-[#e5dfd5] bg-white p-2 shadow-[0_12px_32px_rgba(21,21,21,0.12)]">
              {phoneMenuLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="flex h-12 items-center rounded-[10px] px-4 text-base font-medium hover:bg-[#f4f1ea]"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </details>
        </div>
      </nav>
    </header>
  );
};

// A mailto link for the support address, for pages that print it as text.
export const Post0EmailLink = ({ className }: { className?: string }) => (
  <a href={`mailto:${POST0_SITE.email}`} className={className}>
    {POST0_SITE.email}
  </a>
);

// A card that links to one page of the site, with a small type label.
export const Post0LinkCard = ({
  href,
  label,
  title,
  description,
}: {
  href: string;
  label: string;
  title: string;
  description?: string;
}) => (
  <Link
    href={href}
    className="block rounded-[8px] border border-[#e5dfd5] bg-white p-5 hover:border-[#151515]"
  >
    <p className="text-xs font-semibold uppercase text-[#78716c]">{label}</p>
    <p className="mt-1 font-semibold leading-6">{title}</p>
    {description && (
      <p className="mt-2 leading-7 text-[#625f58]">{description}</p>
    )}
  </Link>
);

// Footer columns, Post Bridge style: every public section of the site, so
// visitors and crawlers reach the tools, comparisons and guides from any page.
// Labels stay short so each fits on one line; a column may hold two groups.
// Built for each request, as a tool behind a switch may be off.
const footerColumns = () => [
  [
    {
      title: 'Product',
      links: [
        { href: '/pricing', label: 'Pricing' },
        { href: '/faq', label: 'FAQ' },
        { href: '/blog', label: 'Blog' },
        { href: '/auth/login', label: 'Sign in' },
      ],
    },
    {
      title: 'Guides',
      links: [
        ...POST0_GUIDES.map((guide) => ({
          href: `/guides/${guide.slug}`,
          label: guide.label,
        })),
        { href: '/cross-post', label: 'Cross-posting guides' },
      ],
    },
  ],
  [
    {
      title: 'AI assistants',
      links: [
        { href: '/mcp', label: 'MCP server' },
        { href: '/developers', label: 'API, CLI and n8n' },
        ...POST0_ASSISTANTS.map((item) => ({
          href: `/mcp/${item.slug}`,
          label: `Post from ${item.name}`,
        })),
      ],
    },
  ],
  [
    {
      title: 'Platforms',
      links: POST0_PLATFORM_PAGES.map((item) => ({
        href: `/schedule/${item.slug}`,
        label: `${item.name} scheduler`,
      })),
    },
  ],
  [
    {
      title: 'Free tools',
      links: post0LiveTools().map((tool) => ({
        href: `/tools/${tool.slug}`,
        label: tool.label,
      })),
    },
  ],
  [
    {
      title: 'Compare',
      links: POST0_COMPARISONS.map((item) => ({
        href: `/compare/${item.slug}`,
        label: `${item.name} alternative`,
      })),
    },
    {
      title: 'Legal',
      links: [
        { href: '/privacy', label: 'Privacy' },
        { href: '/terms', label: 'Terms' },
        { href: POST0_SITE.sourceUrl, label: 'Source code' },
      ],
    },
  ],
];

// Phones get 44px rows; long titles wrap inside their row.
const footerLinkClassName =
  'flex min-h-11 items-center py-2 leading-5 hover:text-[#151515] md:min-h-0 md:py-0';

export const Post0SiteFooter = async () => {
  const account = await getSiteAccount();
  return (
    <footer className="border-t border-[#e5dfd5] bg-white px-6 pb-10 pt-14 md:px-12">
      <div className="mx-auto grid max-w-7xl gap-10 text-sm text-[#625f58] lg:grid-cols-[1fr_4fr]">
        <div className="max-w-xs">
          <Link href="/" className="flex items-center gap-2 text-[#151515]">
            <Image
              src="/logo.svg"
              alt="Post0 logo"
              width={28}
              height={28}
              className="h-7 w-7"
            />
            <span className="text-base font-semibold">{POST0_SITE.name}</span>
          </Link>
          <p className="mt-4 leading-6">{POST0_SITE.tagline}</p>
          <Post0EmailLink className="mt-3 inline-flex min-h-11 items-center font-medium text-[#151515] underline underline-offset-4 md:min-h-0" />
        </div>
        {/* Two columns on phones, three on tablets, all five side by side on wide screens */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3 xl:grid-cols-5">
          {footerColumns().map((groups) => (
            <div key={groups[0].title} className="min-w-0 space-y-8">
              {groups.map((column) => (
                <div key={column.title}>
                  <p className="text-xs font-semibold uppercase text-[#78716c]">
                    {column.title}
                  </p>
                  <ul className="mt-3 md:space-y-3">
                    {column.links.map((link) => (
                      <li key={link.href}>
                        <Link
                          href={
                            account && link.href === '/auth/login'
                              ? account.dashboard
                              : link.href
                          }
                          className={footerLinkClassName}
                        >
                          {account && link.href === '/auth/login'
                            ? 'Dashboard'
                            : link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="mx-auto mt-12 max-w-7xl border-t border-[#e5dfd5] py-3">
        <Post0Badges />
      </div>
      <p className="mx-auto max-w-7xl border-t border-[#e5dfd5] pt-6 text-xs leading-5 text-[#78716c]">
        Post0 is operated by {POST0_SITE.operator},{' '}
        {POST0_SITE.operatorLocation}, as part of{' '}
        <a
          href="https://www.theacorn.studio"
          className="font-medium text-[#151515] underline underline-offset-4"
        >
          The Acorn Studio
        </a>
        . It is open source under the AGPL-3.0
        license and based on Postiz.{' '}
        <a
          href={POST0_SITE.sourceUrl}
          className="font-medium text-[#151515] underline underline-offset-4"
        >
          Get the source code on GitHub
        </a>
        .
      </p>
      {POST0_SITE.appStoreUrl && (
        // Apple's credit line, required wherever its App Store badge appears.
        <p className="mx-auto mt-3 max-w-7xl text-xs leading-5 text-[#78716c]">
          Apple and the Apple logo are trademarks of Apple Inc., registered in
          the U.S. and other countries and regions. App Store is a service mark
          of Apple Inc., registered in the U.S. and other countries and regions.
        </p>
      )}
    </footer>
  );
};

// Renders schema.org JSON-LD. `<` is escaped so page text can never close the
// script tag early.
export const Post0JsonLd = ({ data }: { data: object }) => (
  <script
    type="application/ld+json"
    dangerouslySetInnerHTML={{
      __html: JSON.stringify(data).replace(/</g, '\\u003c'),
    }}
  />
);
