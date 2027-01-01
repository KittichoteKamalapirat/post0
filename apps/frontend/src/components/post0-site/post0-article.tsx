import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  post0PageCover,
  type Post0Art,
} from '@post0/frontend/components/post0-site/post0-art';
import {
  Post0VideoDiagramFigure,
  post0PageDiagram,
} from '@post0/frontend/components/post0-site/post0-video-diagrams';
import {
  Post0InfographicFigure,
  post0PageInfographic,
} from '@post0/frontend/components/post0-site/post0-infographics';
import {
  Post0ScreenFrame,
  post0PageShot,
} from '@post0/frontend/components/post0-site/post0-screens';
import {
  Post0JsonLd,
  Post0SiteFooter,
  Post0SiteHeader,
} from '@post0/frontend/components/post0-site/post0-site.chrome';
import {
  POST0_FREE,
  POST0_SITE,
  type Post0Faq,
} from '@post0/frontend/components/post0-site/post0-site.config';
import {
  post0Graph,
  post0OrganizationSchema,
} from '@post0/frontend/components/post0-site/post0-site.schema';

export type Post0ArticleProps = {
  path: string;
  section: { label: string; path: string };
  title: string;
  description: string;
  // 2–3 sentences that answer the page's question on their own. Shown first
  // and used as the article abstract, so answer engines can quote it.
  answer: ReactNode;
  answerText: string;
  updatedOn: string;
  // Blog posts: first publish date and share image (absolute path).
  publishedOn?: string;
  image?: string;
  faq?: Post0Faq[];
  sources?: { label: string; url: string }[];
  // Closing call to action. Defaults to the cross-posting pitch; platform
  // pages that are not about short video pass their own.
  cta?: { title: string; body: string };
  children: ReactNode;
};

export const Post0Article = ({
  path,
  section,
  title,
  description,
  answer,
  answerText,
  updatedOn,
  publishedOn,
  image,
  faq = [],
  sources = [],
  cta = {
    title: 'Post your next video everywhere at once',
    body: `${POST0_SITE.name} sends one video to TikTok, Instagram Reels and YouTube Shorts with each platform’s settings checked. Your first ${POST0_FREE.videosPerMonth} videos each month are free.`,
  },
  children,
}: Post0ArticleProps) => {
  const url = `${POST0_SITE.url}${path}`;
  const schema = post0Graph(
    post0OrganizationSchema,
    {
      '@type': 'Article',
      '@id': `${url}#article`,
      headline: title,
      description,
      abstract: answerText,
      url,
      dateModified: updatedOn,
      ...(publishedOn ? { datePublished: publishedOn } : {}),
      ...(image ? { image: `${POST0_SITE.url}${image}` } : {}),
      author: { '@id': `${POST0_SITE.url}/#organization` },
      publisher: { '@id': `${POST0_SITE.url}/#organization` },
      mainEntityOfPage: url,
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home',
          item: POST0_SITE.url,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: section.label,
          item: `${POST0_SITE.url}${section.path}`,
        },
        { '@type': 'ListItem', position: 3, name: title, item: url },
      ],
    },
    ...(faq.length
      ? [
          {
            '@type': 'FAQPage',
            mainEntity: faq.map((item) => ({
              '@type': 'Question',
              name: item.question,
              acceptedAnswer: { '@type': 'Answer', text: item.answer },
            })),
          },
        ]
      : [])
  );
  const pageDiagram = post0PageDiagram(path);
  const pageInfographic = pageDiagram ? undefined : post0PageInfographic(path);
  const pageShot =
    pageDiagram || pageInfographic ? undefined : post0PageShot(path);

  return (
    <main className="min-h-screen bg-[#fbfaf7] text-[#151515]">
      <Post0JsonLd data={schema} />
      <Post0SiteHeader />
      <article className="px-6 pb-20 pt-8 md:px-12">
        <div className="mx-auto max-w-3xl">
          <nav className="text-sm text-[#78716c]" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-[#151515]">
              Home
            </Link>
            <span className="mx-2">/</span>
            <Link href={section.path} className="hover:text-[#151515]">
              {section.label}
            </Link>
          </nav>
          <h1 className="mt-4 text-4xl font-bold leading-tight md:text-5xl">
            {title}
          </h1>
          <p className="mt-4 text-sm text-[#78716c]">
            By the {POST0_SITE.name} team ·{' '}
            {publishedOn && publishedOn !== updatedOn ? (
              <>
                Published <time dateTime={publishedOn}>{publishedOn}</time> ·
                Updated{' '}
              </>
            ) : publishedOn ? (
              'Published '
            ) : (
              'Updated '
            )}
            <time dateTime={updatedOn}>{updatedOn}</time>
          </p>
          <Post0Cover art={post0PageCover(path)} />
          <div className="mt-8 rounded-[8px] border border-[#e5dfd5] bg-white p-6 text-lg leading-8 shadow-sm">
            <p className="mb-2 text-sm font-semibold uppercase text-[#78716c]">
              Short answer
            </p>
            {answer}
          </div>
          {pageDiagram && <Post0VideoDiagramFigure diagram={pageDiagram} />}
          {pageInfographic && (
            <Post0InfographicFigure infographic={pageInfographic} />
          )}
          {pageShot && (
            <Post0ScreenFrame
              {...pageShot}
              sizes="(min-width: 768px) 720px, 100vw"
              className="mt-8"
            />
          )}
          <div className="post0-prose mt-10">{children}</div>

          {faq.length > 0 && (
            <section className="mt-14">
              <h2 className="text-2xl font-bold">Frequently asked questions</h2>
              <div className="mt-6 divide-y divide-[#e5dfd5] border-y border-[#e5dfd5]">
                {faq.map((item) => (
                  <div key={item.question} className="py-5">
                    <h3 className="font-semibold">{item.question}</h3>
                    <p className="mt-2 leading-7 text-[#625f58]">
                      {item.answer}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="mt-14 rounded-[8px] bg-[#151515] p-8 text-white">
            <h2 className="text-2xl font-bold">{cta.title}</h2>
            <p className="mt-3 leading-7 text-[#d6d3d1]">{cta.body}</p>
            <Link
              href="/auth/login"
              className="mt-6 inline-flex rounded-[6px] bg-white px-6 py-3 text-sm font-semibold text-[#151515] hover:opacity-90"
            >
              Try Post0 free
            </Link>
          </section>

          {sources.length > 0 && (
            <section className="mt-14 text-sm text-[#625f58]">
              <h2 className="text-base font-semibold text-[#151515]">
                Sources
              </h2>
              <ul className="mt-3 list-disc space-y-1 pl-5">
                {sources.map((source) => (
                  <li key={source.url}>
                    <a
                      href={source.url}
                      rel="noopener"
                      className="underline underline-offset-4 hover:text-[#151515]"
                    >
                      {source.label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </article>
      <Post0SiteFooter />
    </main>
  );
};

// A page's photo, under its heading. Landscape photos are cropped to 16:9;
// square ones (tool pages) stay square. Renders nothing for a page without one.
export const Post0Cover = ({
  art,
  className = '',
}: {
  art?: Post0Art;
  className?: string;
}) =>
  art ? (
    <Image
      src={art.src}
      alt={art.alt}
      width={art.width}
      height={art.height}
      sizes={art.square ? '384px' : '(min-width: 768px) 768px, 100vw'}
      priority
      className={`mt-8 w-full rounded-[14px] border border-[#e5dfd5] bg-[#f4f1ea] object-cover ${
        art.square ? 'aspect-square max-w-sm' : 'aspect-[16/9]'
      } ${className}`}
      style={art.cropTop ? { objectPosition: 'top' } : undefined}
    />
  ) : null;

// Small building blocks for article bodies, styled to match the site.
export const H2 = ({ id, children }: { id?: string; children: ReactNode }) => (
  <h2 id={id} className="mt-12 text-2xl font-bold leading-snug md:text-3xl">
    {children}
  </h2>
);

export const H3 = ({ children }: { children: ReactNode }) => (
  <h3 className="mt-8 text-xl font-semibold">{children}</h3>
);

export const P = ({ children }: { children: ReactNode }) => (
  <p className="mt-4 leading-8 text-[#3f3b35]">{children}</p>
);

export const UL = ({ items }: { items: ReactNode[] }) => (
  <ul className="mt-4 list-disc space-y-2 pl-6 leading-8 text-[#3f3b35]">
    {items.map((item, index) => (
      <li key={index}>{item}</li>
    ))}
  </ul>
);

export const OL = ({
  items,
  start,
}: {
  items: ReactNode[];
  start?: number;
}) => (
  <ol
    start={start}
    className="mt-4 list-decimal space-y-3 pl-6 leading-8 text-[#3f3b35]"
  >
    {items.map((item, index) => (
      <li key={index}>{item}</li>
    ))}
  </ol>
);

export const Table = ({
  head,
  rows,
  caption,
}: {
  head: ReactNode[];
  rows: ReactNode[][];
  caption?: string;
}) => (
  <>
    {/* Phones get one card per row (label, then each column as a pair), so
      nothing is clipped or hidden behind a sideways scroll. */}
    <div className="mt-6 flex flex-col gap-3 sm:hidden">
      {caption && <p className="text-xs text-[#78716c]">{caption}</p>}
      {rows.map((row, rowIndex) => (
        <div
          key={rowIndex}
          className="rounded-[12px] border border-[#e5dfd5] bg-white px-4 py-3 text-sm"
        >
          <div className="font-semibold">{row[0]}</div>
          <dl className="mt-2 flex flex-col gap-2">
            {row.slice(1).map((cell, cellIndex) => (
              <div key={cellIndex}>
                <dt className="text-xs text-[#78716c]">
                  {head[cellIndex + 1]}
                </dt>
                <dd className="text-[#3f3b35]">{cell}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
    <div className="mt-6 hidden overflow-x-auto rounded-[8px] border border-[#e5dfd5] bg-white sm:block">
      <table className="w-full border-collapse text-left text-sm">
        {caption && (
          <caption className="px-4 pt-3 text-left text-xs text-[#78716c]">
            {caption}
          </caption>
        )}
        <thead>
          <tr className="border-b border-[#e5dfd5] bg-[#f4f1ea]">
            {head.map((cell, index) => (
              <th key={index} scope="col" className="px-4 py-3 font-semibold">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr
              key={rowIndex}
              className="border-b border-[#efeae2] last:border-0"
            >
              {row.map((cell, cellIndex) =>
                cellIndex === 0 ? (
                  <th
                    key={cellIndex}
                    scope="row"
                    className="px-4 py-3 align-top font-semibold"
                  >
                    {cell}
                  </th>
                ) : (
                  <td
                    key={cellIndex}
                    className="px-4 py-3 align-top text-[#3f3b35]"
                  >
                    {cell}
                  </td>
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </>
);

export const A = ({ href, children }: { href: string; children: ReactNode }) =>
  href.startsWith('/') ? (
    <Link href={href} className="font-semibold underline underline-offset-4">
      {children}
    </Link>
  ) : (
    <a
      href={href}
      rel="noopener"
      className="font-semibold underline underline-offset-4"
    >
      {children}
    </a>
  );
