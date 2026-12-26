import {
  CUSTOMER_BRAND_DOMAIN,
  CUSTOMER_BRAND_NAME,
} from '@post0/helpers/configuration/brand.config';
import type { HookVersion } from '@post0/frontend/components/tools/tools.types';

const WIDTH = 1080;
const HEIGHT = 1350;
const MARGIN = 96;
const INK = '#242b2e';
const MUTED = '#6b6f70';
const FONT = 'Inter, system-ui, sans-serif';

const wrap = (
  context: CanvasRenderingContext2D,
  text: string,
  width: number
) => {
  const fits = (part: string) => context.measureText(part).width <= width;
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (fits(line ? `${line} ${word}` : word)) {
      line = line ? `${line} ${word}` : word;
      continue;
    }
    if (line) {
      lines.push(line);
    }
    // a language without spaces, or a link, breaks between letters
    line = '';
    for (const letter of word) {
      if (line && !fits(line + letter)) {
        lines.push(line);
        line = '';
      }
      line += letter;
    }
  }
  return line ? [...lines, line] : lines;
};

// The picture a person posts themselves: their line and its score
export const drawHookCard = (
  { line, score }: HookVersion,
  words: { title: string; outOf: string }
) => {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d')!;

  context.fillStyle = '#fbf9f5';
  context.fillRect(0, 0, WIDTH, HEIGHT);

  context.fillStyle = MUTED;
  context.font = `600 40px ${FONT}`;
  context.fillText(words.title, MARGIN, 170);

  context.fillStyle = INK;
  context.font = `800 300px ${FONT}`;
  context.fillText(String(score), MARGIN - 12, 450);
  const scoreWidth = context.measureText(String(score)).width;
  context.fillStyle = MUTED;
  context.font = `600 48px ${FONT}`;
  context.fillText(words.outOf, MARGIN + scoreWidth + 16, 450);

  // a long line gets smaller letters so it always fits above the footer
  const quote = `“${line}”`;
  let size = 76;
  let lines: string[] = [];
  do {
    context.font = `700 ${size}px ${FONT}`;
    lines = wrap(context, quote, WIDTH - MARGIN * 2);
    size -= 6;
  } while (lines.length * (size + 6) * 1.25 > 560 && size > 34);
  context.fillStyle = INK;
  lines.forEach((text, index) =>
    context.fillText(text, MARGIN, 620 + index * (size + 6) * 1.25)
  );

  context.fillStyle = INK;
  context.font = `800 44px ${FONT}`;
  context.fillText(CUSTOMER_BRAND_NAME, MARGIN, HEIGHT - MARGIN);
  context.fillStyle = MUTED;
  context.font = `500 36px ${FONT}`;
  context.textAlign = 'right';
  context.fillText(CUSTOMER_BRAND_DOMAIN, WIDTH - MARGIN, HEIGHT - MARGIN);

  return new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
};
