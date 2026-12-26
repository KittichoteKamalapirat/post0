'use client';

import { useMemo, useState } from 'react';
import { Post0CopyButton } from '@post0/frontend/components/post0-site/post0-copy-button';
import type { Post0HandleRules } from '@post0/frontend/components/post0-site/post0-tools';

// Handle ideas built from the visitor's own words, each checked against the
// platform's rules (POST0_HANDLE_RULES). Nothing is looked up, so
// availability is checked by opening the profile link on the platform.
const words = (value: string) =>
  value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

const capital = (word: string) => word[0].toUpperCase() + word.slice(1);

const escape = (value: string) => value.replace(/[-.]/g, '\\$&');

// The problems with a handle under the platform's rules, in plain words.
export const post0HandleProblems = (
  handle: string,
  rules: Post0HandleRules
) => {
  const problems: string[] = [];
  if (handle.length < rules.min || handle.length > rules.max)
    problems.push(
      `Use ${rules.min} to ${rules.max} characters (this has ${handle.length}).`
    );
  if (new RegExp(`[^A-Za-z0-9${escape(rules.separators)}]`).test(handle))
    problems.push(`Use only letters, numbers, ${rules.separatorsText}.`);
  const edge = new RegExp(
    `^[${escape(rules.noEdge)}]|[${escape(rules.noEdge)}]$`
  );
  if (rules.noEdge && edge.test(handle))
    problems.push(
      rules.noEdge === '.'
        ? 'Don’t end with a period.'
        : `Don’t start or end with ${rules.separatorsText}.`
    );
  return problems;
};

const TOPIC_WORDS = ['daily', 'tips', 'studio', 'club', 'hq', 'diaries', 'lab'];

export const buildPost0Handles = (
  name: string,
  topic: string,
  rules: Post0HandleRules
) => {
  const names = words(name).map((word) => word.toLowerCase());
  const topics = words(topic).map((word) => word.toLowerCase());
  if (!names.length && !topics.length) return [];
  const first = names[0] || '';
  const full = names.join('');
  const topicWord = topics.join('');
  const ideas = [
    full,
    ...Array.from(rules.separators).map((separator) => names.join(separator)),
    topicWord && first && `${first}${topicWord}`,
    ...Array.from(rules.separators).map(
      (separator) => topicWord && first && `${first}${separator}${topicWord}`
    ),
    topicWord && first && `${topicWord}with${first}`,
    ...TOPIC_WORDS.map((word) => `${topicWord || full}${word}`),
    full && `its${full}`,
  ];
  return Array.from(new Set(ideas.filter(Boolean) as string[])).filter(
    (idea) => post0HandleProblems(idea, rules).length === 0
  );
};

// Display names (spaces and capitals allowed), for platforms that show one
// above the handle, such as a YouTube channel name.
export const buildPost0ChannelNames = (name: string, topic: string) => {
  const names = words(name).map(capital);
  const topics = words(topic).map(capital);
  if (!names.length && !topics.length) return [];
  const full = names.join(' ');
  const topicText = topics.join(' ');
  return Array.from(
    new Set(
      [
        full,
        topicText && names[0] && `${topicText} with ${names[0]}`,
        topicText && full && `${full} ${topicText}`,
        topicText && `${topicText} Daily`,
        topicText && `The ${topicText} Lab`,
      ].filter(Boolean) as string[]
    )
  );
};

const inputClassName =
  'mt-2 w-full rounded-[8px] border border-[#d9d4ca] bg-white p-4 text-base text-[#151515] focus:border-[#151515] focus:outline-none';

const IdeaRow = ({ text, href }: { text: string; href?: string }) => (
  <li className="flex min-h-[52px] items-center justify-between gap-3 rounded-[10px] border border-[#e5dfd5] bg-white px-4 py-2">
    <span className="min-w-0 break-all font-semibold text-[#151515]">
      {text}
    </span>
    <span className="flex shrink-0 items-center gap-2">
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-semibold underline underline-offset-4"
        >
          Check
        </a>
      )}
      <Post0CopyButton
        text={text.replace(/^@/, '')}
        className="border-[#d9d4ca] bg-white text-[#151515] hover:border-[#151515]"
      />
    </span>
  </li>
);

export const Post0HandleGenerator = ({
  rules,
  channelNames = false,
  placeholder,
}: {
  rules: Post0HandleRules;
  channelNames?: boolean;
  placeholder: { name: string; topic: string; check: string };
}) => {
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [check, setCheck] = useState('');
  const handles = useMemo(
    () => buildPost0Handles(name, topic, rules),
    [name, topic, rules]
  );
  const names = useMemo(
    () => (channelNames ? buildPost0ChannelNames(name, topic) : []),
    [channelNames, name, topic]
  );
  const checked = check.replace(/^@/, '').trim();
  const problems = checked ? post0HandleProblems(checked, rules) : [];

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
            placeholder={placeholder.name}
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
            placeholder={placeholder.topic}
            className={inputClassName}
          />
        </label>
      </div>

      {handles.length ? (
        <>
          {names.length > 0 && (
            <>
              <p className="mt-6 text-sm font-semibold text-[#151515]">
                Channel name ideas
              </p>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {names.map((idea) => (
                  <IdeaRow key={idea} text={idea} />
                ))}
              </ul>
            </>
          )}
          <p className="mt-6 text-sm font-semibold text-[#151515]">
            {channelNames ? 'Handle ideas' : 'Username ideas'}
          </p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {handles.map((idea) => (
              <IdeaRow
                key={idea}
                text={`@${idea}`}
                href={`${rules.profileUrl}${idea}`}
              />
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-6 rounded-[12px] border border-dashed border-[#d9d4ca] p-5 text-sm text-[#625f58]">
          Type your name to see ideas.
        </p>
      )}

      <div className="mt-10 rounded-[12px] border border-[#e5dfd5] bg-white p-5">
        <label className="block">
          <span className="text-sm font-semibold text-[#151515]">
            Check a {channelNames ? 'handle' : 'username'} you already have in
            mind
          </span>
          <input
            type="text"
            value={check}
            onChange={(event) => setCheck(event.target.value)}
            placeholder={placeholder.check}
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
                @{checked} follows {rules.platform}’s rules. Open{' '}
                <a
                  href={`${rules.profileUrl}${checked}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline underline-offset-4"
                >
                  {rules.profileUrl.replace('https://www.', '')}
                  {checked}
                </a>{' '}
                to see if someone already has it.
              </p>
            ))}
        </div>
      </div>
    </div>
  );
};
