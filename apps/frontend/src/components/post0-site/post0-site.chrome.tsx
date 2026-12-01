import Image from 'next/image';
import Link from 'next/link';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';

const navLinks = [
  { href: '/guides', label: 'Guides' },
  { href: '/blog', label: 'Blog' },
  { href: '/compare', label: 'Compare' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/faq', label: 'FAQ' },
];

export const Post0SiteHeader = () => (
  <header className="px-6 py-5 md:px-12">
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
      <Link
        href="/auth/login"
        className="rounded-[6px] bg-[#151515] px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
      >
        Sign in
      </Link>
    </nav>
  </header>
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
      <div className="flex flex-wrap gap-5">
        <Link href="/guides" className="hover:text-[#151515]">
          Guides
        </Link>
        <Link href="/blog" className="hover:text-[#151515]">
          Blog
        </Link>
        <Link href="/compare" className="hover:text-[#151515]">
          Compare
        </Link>
        <Link href="/cross-post" className="hover:text-[#151515]">
          Cross-post guides
        </Link>
        <Link href="/tools" className="hover:text-[#151515]">
          Free tools
        </Link>
        <Link href="/pricing" className="hover:text-[#151515]">
          Pricing
        </Link>
        <Link href="/faq" className="hover:text-[#151515]">
          FAQ
        </Link>
        <Link href="/mcp" className="hover:text-[#151515]">
          MCP
        </Link>
        <Link href="/privacy" className="hover:text-[#151515]">
          Privacy
        </Link>
        <Link href="/terms" className="hover:text-[#151515]">
          Terms
        </Link>
        <a href={POST0_SITE.sourceCodeUrl} className="hover:text-[#151515]">
          Source code
        </a>
        <a href={`mailto:${POST0_SITE.email}`} className="hover:text-[#151515]">
          {POST0_SITE.email}
        </a>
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
