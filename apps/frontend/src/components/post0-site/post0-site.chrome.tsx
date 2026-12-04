import Image from 'next/image';
import Link from 'next/link';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';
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
];

export const Post0SiteHeader = () => (
  <header className="relative px-6 py-5 md:px-12">
    <nav className="mx-auto flex max-w-6xl items-center justify-between">
      <Link href="/" className="flex items-center gap-2">
        <Image
          src="/post0/logo.svg"
          alt="Post0 logo"
          width={32}
          height={32}
          className="h-8 w-8"
          priority
        />
        <span className="text-lg font-semibold">{POST0_SITE.name}</span>
      </Link>
      <div className="hidden items-center gap-6 text-sm font-medium text-[#625f58] md:flex">
        {navLinks.map((link) => (
          <Link key={link.href} href={link.href} className="hover:text-[#151515]">
            {link.label}
          </Link>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <Link
          href="/auth/login"
          className={`inline-flex h-10 px-5 text-sm ${pillPrimaryClassName}`}
        >
          Sign in
        </Link>
        {/* A native <details> menu: works in this server component with no JS */}
        <details className="group md:hidden">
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
              <path className="group-open:hidden" d="M4 7h16M4 12h16M4 17h16" />
              <path className="hidden group-open:block" d="M6 6l12 12M18 6 6 18" />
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

const footerLinks = [
  { href: '/guides', label: 'Guides' },
  { href: '/blog', label: 'Blog' },
  { href: '/compare', label: 'Compare' },
  { href: '/cross-post', label: 'Cross-post guides' },
  { href: '/tools', label: 'Free tools' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/faq', label: 'FAQ' },
  { href: '/mcp', label: 'MCP' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
];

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

export const Post0SiteFooter = () => (
  <footer className="border-t border-[#e5dfd5] bg-white px-6 py-8 md:px-12">
    <div className="mx-auto flex max-w-6xl flex-col gap-4 text-sm text-[#625f58] md:flex-row md:items-center md:justify-between">
      <div className="flex items-center gap-2">
        <Image
          src="/post0/logo.svg"
          alt="Post0 logo"
          width={24}
          height={24}
          className="h-6 w-6"
        />
        <span>
          Post0 is operated by {POST0_SITE.operator}, {POST0_SITE.operatorLocation}.
        </span>
      </div>
      {/* Two columns of 44px rows on phones, one wrapping row from md up */}
      <div className="grid grid-cols-2 gap-x-4 md:flex md:flex-wrap md:gap-x-5 md:gap-y-2">
        {footerLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="flex min-h-11 items-center hover:text-[#151515] md:min-h-0"
          >
            {link.label}
          </Link>
        ))}
        <Post0EmailLink className="flex min-h-11 items-center hover:text-[#151515] md:min-h-0" />
      </div>
    </div>
  </footer>
);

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
