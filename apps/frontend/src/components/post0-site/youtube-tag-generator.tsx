'use client';

import { useMemo, useState } from 'react';
import { Post0CopyButton } from '@post0/frontend/components/post0-site/post0-copy-button';
import { YOUTUBE_TAGS_LIMIT } from '@post0/frontend/components/post0-site/post0-tools';

// Tags are built from the visitor's own words with a few search patterns.
// Nothing is looked up; YouTube says tags matter little for discovery, so a
// short, accurate list is the goal.
const clean = (value: string) =>
  value
    .toLowerCase()
    .replace(/[<>,#"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const buildYouTubeTags = (topic: string, extras: string) => {
  const main = clean(topic);
  const words = extras.split(/[,\n]/).map(clean).filter(Boolean);
  if (!main) return words;
  return Array.from(
    new Set([
      main,
      ...words,
      `${main} guide`,
      `${main} tutorial`,
      `${main} for beginners`,
      `${main} tips`,
      `${main} explained`,
      ...words.map((word) => `${main} ${word}`),
    ])
  ).filter((tag) => tag.length <= 100);
};

// How YouTube counts the tags box: each tag, a comma between tags and two
// quote marks around a tag that has a space.
export const youTubeTagsLength = (tags: string[]) =>
  tags.reduce(
    (total, tag, index) =>
      total +
      Array.from(tag).length +
      (tag.includes(' ') ? 2 : 0) +
      (index ? 1 : 0),
    0
  );

const inputClassName =
  'mt-2 w-full rounded-[8px] border border-[#d9d4ca] bg-white p-4 text-base text-[#151515] focus:border-[#151515] focus:outline-none';

export const YouTubeTagGenerator = () => {
  const [topic, setTopic] = useState('');
  const [extras, setExtras] = useState('');
  const [removed, setRemoved] = useState<string[]>([]);
  const all = useMemo(() => buildYouTubeTags(topic, extras), [topic, extras]);
  const tags = all.filter((tag) => !removed.includes(tag));
  const length = youTubeTagsLength(tags);
  const over = length > YOUTUBE_TAGS_LIMIT;

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block">
          <span className="text-sm font-semibold text-[#151515]">
            What is the video about?
          </span>
          <input
            type="text"
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder="sourdough bread"
            className={inputClassName}
          />
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-[#151515]">
            Other words people might search (optional, comma separated)
          </span>
          <input
            type="text"
            value={extras}
            onChange={(event) => setExtras(event.target.value)}
            placeholder="no knead, starter, sourdough recipe"
            className={inputClassName}
          />
        </label>
      </div>

      {tags.length > 0 || removed.length > 0 ? (
        <div className="mt-6 rounded-[12px] border border-[#e5dfd5] bg-white p-5">
          <p className="text-sm text-[#625f58]">Click a tag to remove it.</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {tags.map((tag) => (
              <li key={tag}>
                <button
                  type="button"
                  onClick={() => setRemoved([...removed, tag])}
                  aria-label={`Remove tag ${tag}`}
                  className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#d9d4ca] bg-[#f8f6f1] px-3 text-sm text-[#151515] hover:border-[#151515]"
                >
                  {tag}
                  <span aria-hidden="true" className="text-[#78716c]">
                    ×
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p
              aria-live="polite"
              className={`text-sm ${
                over ? 'font-semibold text-[#b91c1c]' : 'text-[#625f58]'
              }`}
            >
              {length} / {YOUTUBE_TAGS_LIMIT} characters
              {over && ' (remove a few tags)'}
            </p>
            <Post0CopyButton
              text={tags.join(', ')}
              label="Copy tags"
              className="border-[#151515] bg-[#151515] text-white"
            />
            {removed.length > 0 && (
              <button
                type="button"
                onClick={() => setRemoved([])}
                className="text-sm font-semibold underline underline-offset-4"
              >
                Bring back removed tags
              </button>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-6 rounded-[12px] border border-dashed border-[#d9d4ca] p-5 text-sm text-[#625f58]">
          Type a topic to see tags.
        </p>
      )}
    </div>
  );
};
