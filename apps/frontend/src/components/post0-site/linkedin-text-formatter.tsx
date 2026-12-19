'use client';

import { useRef, useState } from 'react';
import { Post0CopyButton } from '@post0/frontend/components/post0-site/post0-copy-button';

import {
  LINKEDIN_FOLD,
  LINKEDIN_POST_LIMIT,
} from '@post0/frontend/components/post0-site/post0-tools';

// LinkedIn posts are plain text, so "bold" and "italic" are Unicode letters
// from the Mathematical Alphanumeric Symbols block that look styled.

type Style = 'bold' | 'italic' | 'boldItalic';

// First code point of A, a and 0 in each sans-serif style.
const STYLE_STARTS: Record<
  Style,
  { upper: number; lower: number; digit?: number }
> = {
  bold: { upper: 0x1d5d4, lower: 0x1d5ee, digit: 0x1d7ec },
  italic: { upper: 0x1d608, lower: 0x1d622 },
  boldItalic: { upper: 0x1d63c, lower: 0x1d656 },
};

// Styled letter -> plain letter, for every style above.
const PLAIN = new Map<string, string>();
Object.values(STYLE_STARTS).forEach(({ upper, lower, digit }) => {
  for (let index = 0; index < 26; index++) {
    PLAIN.set(
      String.fromCodePoint(upper + index),
      String.fromCharCode(65 + index)
    );
    PLAIN.set(
      String.fromCodePoint(lower + index),
      String.fromCharCode(97 + index)
    );
  }
  if (digit) {
    for (let index = 0; index < 10; index++) {
      PLAIN.set(
        String.fromCodePoint(digit + index),
        String.fromCharCode(48 + index)
      );
    }
  }
});

export const toPlain = (text: string) =>
  Array.from(text, (char) => PLAIN.get(char) ?? char).join('');

export const toStyle = (text: string, style: Style) => {
  const { upper, lower, digit } = STYLE_STARTS[style];
  return Array.from(toPlain(text), (char) => {
    const code = char.charCodeAt(0);
    if (code >= 65 && code <= 90)
      return String.fromCodePoint(upper + code - 65);
    if (code >= 97 && code <= 122)
      return String.fromCodePoint(lower + code - 97);
    if (digit && code >= 48 && code <= 57)
      return String.fromCodePoint(digit + code - 48);
    return char;
  }).join('');
};

const toBullets = (text: string) =>
  text
    .split('\n')
    .map((line) => (line.trim() && !line.startsWith('• ') ? `• ${line}` : line))
    .join('\n');

const ACTIONS: { label: string; apply: (text: string) => string }[] = [
  { label: 'Bold', apply: (text) => toStyle(text, 'bold') },
  { label: 'Italic', apply: (text) => toStyle(text, 'italic') },
  { label: 'Bold italic', apply: (text) => toStyle(text, 'boldItalic') },
  { label: '• Bullets', apply: toBullets },
  { label: 'Clear styling', apply: toPlain },
];

const SAMPLE =
  'I posted the same video to 3 apps every day for a month.\n\nHere is what I learned:\nShort hooks win\nPosting time matters less than you think\nOne tool for all three saves an hour a day\n\nWhat would you add?';

export const LinkedInTextFormatter = () => {
  const [text, setText] = useState(SAMPLE);
  const [device, setDevice] = useState<keyof typeof LINKEDIN_FOLD>('desktop');
  const [expanded, setExpanded] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);

  // Styles the selected text, or the whole post when nothing is selected.
  const apply = (transform: (value: string) => string) => {
    const input = field.current;
    const start = input?.selectionStart ?? 0;
    const end = input?.selectionEnd ?? 0;
    const [from, to] = start === end ? [0, text.length] : [start, end];
    const middle = transform(text.slice(from, to));
    setText(text.slice(0, from) + middle + text.slice(to));
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(from, from + middle.length);
    });
  };

  const fold = LINKEDIN_FOLD[device];
  const length = text.length;
  const folded = Array.from(text).length > fold && !expanded;
  const preview = folded
    ? Array.from(text).slice(0, fold).join('').trimEnd()
    : text;
  const over = length > LINKEDIN_POST_LIMIT;

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {ACTIONS.map((action) => (
          <button
            key={action.label}
            type="button"
            // keep the selection in the text box when the button is pressed
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => apply(action.apply)}
            className="rounded-full border border-[#d9d4ca] bg-white px-4 py-2 text-sm font-semibold text-[#151515] hover:border-[#151515]"
          >
            {action.label}
          </button>
        ))}
      </div>
      <label className="mt-4 block">
        <span className="sr-only">Your LinkedIn post</span>
        <textarea
          ref={field}
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={10}
          className="w-full rounded-[8px] border border-[#d9d4ca] bg-white p-4 text-base leading-7 text-[#151515] focus:border-[#151515] focus:outline-none"
        />
      </label>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <p
          className={`text-sm ${
            over ? 'font-semibold text-[#b91c1c]' : 'text-[#625f58]'
          }`}
        >
          {length.toLocaleString('en-US')} /{' '}
          {LINKEDIN_POST_LIMIT.toLocaleString('en-US')} characters
          {over ? ': too long for a LinkedIn post' : ''}
        </p>
        <Post0CopyButton
          text={text}
          label="Copy post"
          className="border-[#151515] bg-[#151515] text-white"
        />
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-2">
        <span className="mr-2 text-sm font-semibold text-[#151515]">
          Preview
        </span>
        {(Object.keys(LINKEDIN_FOLD) as (keyof typeof LINKEDIN_FOLD)[]).map(
          (item) => (
            <button
              key={item}
              type="button"
              aria-pressed={item === device}
              onClick={() => {
                setDevice(item);
                setExpanded(false);
              }}
              className={`rounded-full border px-4 py-1.5 text-sm font-semibold capitalize ${
                item === device
                  ? 'border-[#151515] bg-[#151515] text-white'
                  : 'border-[#d9d4ca] bg-white text-[#151515] hover:border-[#151515]'
              }`}
            >
              {item}
            </button>
          )
        )}
      </div>
      <div
        className={`mt-3 rounded-[8px] border border-[#e5dfd5] bg-white p-4 ${
          device === 'mobile' ? 'max-w-[380px]' : 'max-w-[560px]'
        }`}
      >
        <div className="flex items-center gap-3">
          <span
            className="h-10 w-10 rounded-full bg-[#e5dfd5]"
            aria-hidden="true"
          />
          <span>
            <span className="block text-sm font-semibold text-[#151515]">
              Your name
            </span>
            <span className="block text-xs text-[#78716c]">
              Your headline · 1m
            </span>
          </span>
        </div>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-[#151515]">
          {preview}
          {folded && (
            <>
              …{' '}
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="font-semibold text-[#625f58] hover:underline"
              >
                see more
              </button>
            </>
          )}
        </p>
      </div>
      <p className="mt-3 text-sm text-[#78716c]">
        LinkedIn shows about {LINKEDIN_FOLD.desktop} characters on a computer
        and {LINKEDIN_FOLD.mobile} on a phone before “see more”, and fewer when
        the opening has line breaks. Put the hook before the cut.
      </p>
    </div>
  );
};
