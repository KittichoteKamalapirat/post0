'use client';

import { useState } from 'react';
import {
  YOUTUBE_TITLE_LIMIT,
  YOUTUBE_TITLE_VIEWS,
} from '@post0/frontend/components/post0-site/post0-tools';

const cut = (title: string, visible: number) => {
  const chars = Array.from(title);
  return chars.length > visible
    ? `${chars.slice(0, visible).join('').trimEnd()}…`
    : title;
};

export const YouTubeTitleChecker = () => {
  const [title, setTitle] = useState('');
  const length = Array.from(title).length;
  const blocked = /[<>]/.test(title);
  const over = length > YOUTUBE_TITLE_LIMIT;
  const shown = title || 'Type a title to see how it looks';

  const notes: { tone: 'bad' | 'ok'; text: string }[] = [];
  if (title) {
    if (over)
      notes.push({
        tone: 'bad',
        text: `${
          length - YOUTUBE_TITLE_LIMIT
        } characters over YouTube’s ${YOUTUBE_TITLE_LIMIT}-character limit. YouTube Studio will not save it.`,
      });
    if (blocked)
      notes.push({
        tone: 'bad',
        text: 'Remove < and >. YouTube does not allow them in titles.',
      });
    if (!over && length > YOUTUBE_TITLE_VIEWS[0].visible)
      notes.push({
        tone: 'ok',
        text: `Phones often cut titles after about ${YOUTUBE_TITLE_VIEWS[0].visible} characters. Make sure the words that matter come first.`,
      });
    if (!over && !blocked && length <= YOUTUBE_TITLE_VIEWS[0].visible)
      notes.push({
        tone: 'ok',
        text: 'Short enough to show in full on most screens.',
      });
  }

  return (
    <div>
      <label className="block">
        <span className="text-sm font-semibold text-[#151515]">
          Video title
        </span>
        <input
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="How I edit a week of Shorts in one hour"
          className="mt-2 w-full rounded-[8px] border border-[#d9d4ca] bg-white p-4 text-base text-[#151515] focus:border-[#151515] focus:outline-none"
        />
      </label>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#efeae1]">
        <div
          className={`h-full ${
            over || blocked ? 'bg-[#b91c1c]' : 'bg-[#151515]'
          }`}
          style={{
            width: `${Math.min(100, (length / YOUTUBE_TITLE_LIMIT) * 100)}%`,
          }}
        />
      </div>
      <p
        className={`mt-2 text-sm ${
          over ? 'font-semibold text-[#b91c1c]' : 'text-[#625f58]'
        }`}
      >
        {length} / {YOUTUBE_TITLE_LIMIT} characters
      </p>

      <div aria-live="polite">
        {notes.length > 0 && (
          <ul className="mt-4 grid gap-2">
            {notes.map((note) => (
              <li
                key={note.text}
                className={`rounded-[6px] p-3 text-sm ${
                  note.tone === 'bad'
                    ? 'bg-[#fbebeb] text-[#7f1d1d]'
                    : 'bg-[#f3f0ea] text-[#3f3b35]'
                }`}
              >
                {note.text}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        {YOUTUBE_TITLE_VIEWS.map((view) => (
          <div key={view.id}>
            <p className="text-sm font-semibold text-[#151515]">{view.label}</p>
            <div className="mt-2 rounded-[8px] border border-[#e5dfd5] bg-white p-3">
              <div
                className="aspect-video rounded-[6px] bg-[#2a2723]"
                aria-hidden="true"
              />
              <p className="mt-3 break-words text-sm font-semibold leading-5 text-[#151515]">
                {cut(shown, view.visible)}
              </p>
              <p className="mt-1 text-xs text-[#78716c]">
                Your channel · 1K views
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
