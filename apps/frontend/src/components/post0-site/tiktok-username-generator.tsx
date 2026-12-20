'use client';

import { useMemo, useState } from 'react';
import { Post0CopyButton } from '@post0/frontend/components/post0-site/post0-copy-button';
import { TIKTOK_USERNAME_LENGTH } from '@post0/frontend/components/post0-site/post0-tools';

// Username ideas built from the visitor's own words, each checked against
// TikTok's rules. Nothing is looked up, so availability is checked by
// opening the profile link on TikTok.
const slug = (value: string) =>
  value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

// The problems with a username under TikTok's rules, in plain words.
export const tiktokUsernameProblems = (username: string) => {
  const problems: string[] = [];
  const { min, max } = TIKTOK_USERNAME_LENGTH;
  if (username.length < min || username.length > max)
    problems.push(
      `Use ${min} to ${max} characters (this has ${username.length}).`
    );
  if (/[^A-Za-z0-9._]/.test(username))
    problems.push('Use only letters, numbers, underscores and periods.');
  if (username.endsWith('.')) problems.push('Don’t end with a period.');
  return problems;
};

const TOPIC_WORDS = ['daily', 'tips', 'studio', 'club', 'hq', 'diaries', 'lab'];

export const buildTikTokUsernames = (name: string, topic: string) => {
  const names = slug(name);
  const topics = slug(topic);
  if (!names.length && !topics.length) return [];
  const first = names[0] || '';
  const full = names.join('');
  const topicWord = topics.join('');
  const ideas = [
    full,
    names.join('.'),
    names.join('_'),
    topicWord && first && `${first}${topicWord}`,
    topicWord && first && `${first}.${topicWord}`,
    topicWord && first && `${topicWord}with${first}`,
    topicWord && first && `${first}_${topicWord}`,
    ...TOPIC_WORDS.map((word) => `${topicWord || full}${word}`),
    first && topicWord && `${first}s.${topicWord}`,
    full && `its${full}`,
    full && `${full}.tv`,
  ];
  return Array.from(new Set(ideas.filter(Boolean) as string[])).filter(
    (idea) => tiktokUsernameProblems(idea).length === 0
  );
};

const inputClassName =
  'mt-2 w-full rounded-[8px] border border-[#d9d4ca] bg-white p-4 text-base text-[#151515] focus:border-[#151515] focus:outline-none';

export const TikTokUsernameGenerator = () => {
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [check, setCheck] = useState('');
  const ideas = useMemo(() => buildTikTokUsernames(name, topic), [name, topic]);
  const checked = check.replace(/^@/, '').trim();
  const problems = checked ? tiktokUsernameProblems(checked) : [];

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block">
          <span className="text-sm font-semibold text-[#151515]">
            Your name or brand
          </span>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Mia Chen"
            className={inputClassName}
          />
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-[#151515]">
            What you post about (optional)
          </span>
          <input
            type="text"
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder="baking"
            className={inputClassName}
          />
        </label>
      </div>

      {ideas.length ? (
        <ul className="mt-6 grid gap-2 sm:grid-cols-2">
          {ideas.map((idea) => (
            <li
              key={idea}
              className="flex min-h-[52px] items-center justify-between gap-3 rounded-[10px] border border-[#e5dfd5] bg-white px-4 py-2"
            >
              <span className="min-w-0 break-all font-semibold text-[#151515]">
                @{idea}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <a
                  href={`https://www.tiktok.com/@${idea}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-semibold underline underline-offset-4"
                >
                  Check
                </a>
                <Post0CopyButton
                  text={idea}
                  className="border-[#d9d4ca] bg-white text-[#151515] hover:border-[#151515]"
                />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 rounded-[12px] border border-dashed border-[#d9d4ca] p-5 text-sm text-[#625f58]">
          Type your name to see username ideas.
        </p>
      )}

      <div className="mt-10 rounded-[12px] border border-[#e5dfd5] bg-white p-5">
        <label className="block">
          <span className="text-sm font-semibold text-[#151515]">
            Check a username you already have in mind
          </span>
          <input
            type="text"
            value={check}
            onChange={(event) => setCheck(event.target.value)}
            placeholder="@mia.bakes"
            className={inputClassName}
          />
        </label>
        <div aria-live="polite">
          {checked &&
            (problems.length ? (
              <ul className="mt-3 grid gap-2">
                {problems.map((problem) => (
                  <li
                    key={problem}
                    className="rounded-[6px] bg-[#fbebeb] p-3 text-sm text-[#7f1d1d]"
                  >
                    {problem}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-[6px] bg-[#f3f0ea] p-3 text-sm text-[#3f3b35]">
                @{checked} follows TikTok’s rules. Open{' '}
                <a
                  href={`https://www.tiktok.com/@${checked}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline underline-offset-4"
                >
                  tiktok.com/@{checked}
                </a>{' '}
                to see if someone already has it.
              </p>
            ))}
        </div>
      </div>
    </div>
  );
};
