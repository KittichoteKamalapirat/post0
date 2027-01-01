import type { ReactNode } from 'react';
import Image from 'next/image';
import {
  A,
  H2,
  H3,
  OL,
  P,
  Table,
  UL,
} from '@post0/frontend/components/post0-site/post0-article';

// Renders the small Markdown subset blog posts are written in, using the same
// building blocks as the guides:
//   ## Heading / ### Subheading
//   - bullet item        1. numbered item
//   | table | row |      (first row is the header; |---| rows are skipped)
//   ![alt text](/path.webp 1200x800)   a picture with its size, on its own line
//   blank line between paragraphs
// Inline: **bold** and [link](/path or https://...).

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

export const renderInline = (text: string): ReactNode[] => {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > last) out.push(text.slice(last, index));
    if (match[1] !== undefined) {
      out.push(<strong key={key++}>{renderInline(match[1])}</strong>);
    } else {
      out.push(
        <A key={key++} href={match[3]}>
          {match[2]}
        </A>
      );
    }
    last = index + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
};

const IMAGE = /^!\[([^\]]+)\]\((\S+) (\d+)x(\d+)\)$/;

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim());

export const Post0Markdown = ({ source }: { source: string }) => {
  const lines = source.trim().split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  const take = (test: (line: string) => boolean) => {
    const group: string[] = [];
    while (i < lines.length && test(lines[i].trim())) group.push(lines[i++].trim());
    return group;
  };

  while (i < lines.length) {
    const line = lines[i].trim();
    const key = blocks.length;
    const image = line.match(IMAGE);
    if (!line) {
      i++;
    } else if (image) {
      blocks.push(
        <Image
          key={key}
          src={image[2]}
          alt={image[1]}
          width={Number(image[3])}
          height={Number(image[4])}
          sizes="(min-width: 448px) 448px, 100vw"
          className="mx-auto mt-8 h-auto w-full max-w-md rounded-[14px] border border-[#e5dfd5]"
        />
      );
      i++;
    } else if (line.startsWith('### ')) {
      blocks.push(<H3 key={key}>{renderInline(line.slice(4))}</H3>);
      i++;
    } else if (line.startsWith('## ')) {
      const text = line.slice(3);
      blocks.push(
        <H2 key={key} id={slugify(text)}>
          {renderInline(text)}
        </H2>
      );
      i++;
    } else if (line.startsWith('- ')) {
      const items = take((l) => l.startsWith('- '));
      blocks.push(
        <UL key={key} items={items.map((l) => renderInline(l.slice(2)))} />
      );
    } else if (/^\d+\. /.test(line)) {
      const items = take((l) => /^\d+\. /.test(l));
      blocks.push(
        <OL
          key={key}
          items={items.map((l) => renderInline(l.replace(/^\d+\. /, '')))}
          start={parseInt(items[0], 10)}
        />
      );
    } else if (line.startsWith('|')) {
      const rows = take((l) => l.startsWith('|'))
        .filter((l) => !/^\|[\s|:-]+\|$/.test(l))
        .map(cells);
      const [head, ...body] = rows;
      // A block of only separator rows has no header; skip it, don't crash the page.
      if (!head) continue;
      blocks.push(
        <Table
          key={key}
          head={head.map((cell) => renderInline(cell))}
          rows={body.map((row) => row.map((cell) => renderInline(cell)))}
        />
      );
    } else {
      const para = take(
        (l) => !!l && !IMAGE.test(l) && !/^(#{2,3} |- |\d+\. |\|)/.test(l)
      );
      blocks.push(<P key={key}>{renderInline(para.join(' '))}</P>);
    }
  }
  return <>{blocks}</>;
};
