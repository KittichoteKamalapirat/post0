'use client';

import { useMemo, useState } from 'react';
import { POST0_CAPTION_LIMITS } from '@post0/frontend/components/post0-site/post0-video-specs';

type VideoType = {
  id: string;
  label: string;
  hashtags: string[];
  hooks: string[];
};

// Hook templates per kind of video; {topic} is replaced with what the user
// typed. Format hashtags describe the kind of video, never generic reach
// tags like #fyp or #viral.
const VIDEO_TYPES: VideoType[] = [
  {
    id: 'tutorial',
    label: 'How-to',
    hashtags: ['howto', 'tutorial'],
    hooks: [
      'How to {topic} in under a minute.',
      'The easiest way to {topic}, step by step.',
      'You’ve been doing {topic} the hard way.',
    ],
  },
  {
    id: 'tips',
    label: 'Tips',
    hashtags: ['tips', 'tipsandtricks'],
    hooks: [
      '3 {topic} tips I wish I knew sooner.',
      'Stop making this {topic} mistake.',
      'One small change that made {topic} so much easier.',
    ],
  },
  {
    id: 'story',
    label: 'Story',
    hashtags: ['storytime'],
    hooks: [
      'I tried {topic} for 30 days. Here’s what happened.',
      'Nobody warned me about this part of {topic}.',
      'This is the moment {topic} finally clicked for me.',
    ],
  },
  {
    id: 'behind',
    label: 'Behind the scenes',
    hashtags: ['behindthescenes'],
    hooks: [
      'What {topic} actually looks like behind the scenes.',
      'The part of {topic} nobody films.',
      'A real, unfiltered look at {topic}.',
    ],
  },
  {
    id: 'review',
    label: 'Review',
    hashtags: ['review', 'honestreview'],
    hooks: [
      'An honest review of {topic}.',
      'Is {topic} worth it? My honest take.',
      'I tested {topic} so you don’t have to.',
    ],
  },
  {
    id: 'day',
    label: 'Day in the life',
    hashtags: ['dayinthelife'],
    hooks: [
      'A day in my life: {topic} edition.',
      'Come with me for a day of {topic}.',
      'What a normal day of {topic} looks like for me.',
    ],
  },
];

const CALLS_TO_ACTION = [
  'Save this for later.',
  'Follow for part 2.',
  'What would you add? Tell me in the comments.',
];

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'for',
  'from',
  'how',
  'i',
  'in',
  'into',
  'is',
  'it',
  'my',
  'of',
  'on',
  'or',
  'the',
  'this',
  'to',
  'with',
  'you',
  'your',
]);

const words = (topic: string) =>
  topic
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

// Hashtags from the topic itself: the whole phrase, then each meaningful
// word, then the format tags of the chosen kind of video.
const buildHashtags = (topic: string, type: VideoType) => {
  const all = words(topic);
  const tags = [
    all.length > 1 ? all.join('') : '',
    ...all.filter((word) => word.length > 2 && !STOP_WORDS.has(word)),
    ...type.hashtags,
  ].filter((tag) => tag && tag.length <= 40);
  return Array.from(new Set(tags)).slice(0, 8);
};

const hashtagCount = (text: string) =>
  (text.match(/#[\p{L}\p{N}_]+/gu) || []).length;

const characterCount = (text: string) => Array.from(text).length;

const byteCount = (text: string) => new TextEncoder().encode(text).length;

type Row = {
  label: string;
  value: number;
  max: number;
  unit: string;
  tip: string;
};

export const CaptionHashtagGenerator = () => {
  const [topic, setTopic] = useState('');
  const [typeId, setTypeId] = useState(VIDEO_TYPES[0].id);
  const [selected, setSelected] = useState<string[] | null>(null);
  const [caption, setCaption] = useState('');
  const [copied, setCopied] = useState(false);

  const type = VIDEO_TYPES.find((item) => item.id === typeId) || VIDEO_TYPES[0];
  const cleanTopic = topic.trim().replace(/\s+/g, ' ');
  const hashtags = useMemo(
    () => buildHashtags(cleanTopic, type),
    [cleanTopic, type]
  );
  // Until the user picks tags themselves, the first five are selected: the
  // most Instagram allows and plenty for TikTok and Shorts.
  const chosen = selected
    ? selected.filter((tag) => hashtags.includes(tag))
    : hashtags.slice(0, POST0_CAPTION_LIMITS.instagramHashtags);
  const hashtagLine = chosen.map((tag) => `#${tag}`).join(' ');

  const hooks = cleanTopic
    ? type.hooks.map((hook) => hook.replace('{topic}', cleanTopic))
    : [];

  const toggle = (tag: string) =>
    setSelected(
      chosen.includes(tag)
        ? chosen.filter((item) => item !== tag)
        : [...chosen, tag]
    );

  const applyHook = (hook: string, index: number) =>
    setCaption(
      [hook, CALLS_TO_ACTION[index % CALLS_TO_ACTION.length], hashtagLine]
        .filter(Boolean)
        .join('\n\n')
    );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const tags = hashtagCount(caption);
  const firstLine = caption.split('\n')[0] || '';
  const rows: Row[] = [
    {
      label: 'TikTok caption',
      value: characterCount(caption),
      max: POST0_CAPTION_LIMITS.tiktokCaptionChars,
      unit: 'characters',
      tip: 'Hashtags and mentions count toward the limit.',
    },
    {
      label: 'Instagram caption',
      value: characterCount(caption),
      max: POST0_CAPTION_LIMITS.instagramCaptionChars,
      unit: 'characters',
      tip: 'Only the first line or two show before “more”.',
    },
    {
      label: 'Instagram hashtags',
      value: tags,
      max: POST0_CAPTION_LIMITS.instagramHashtags,
      unit: 'hashtags',
      tip: 'Instagram is limiting posts and Reels to five hashtags.',
    },
    {
      label: 'YouTube Shorts title (first line)',
      value: characterCount(firstLine),
      max: POST0_CAPTION_LIMITS.youtubeTitleChars,
      unit: 'characters',
      tip: 'Use the first line as the title; it does most of the work on Shorts.',
    },
    {
      label: 'YouTube description',
      value: byteCount(caption),
      max: POST0_CAPTION_LIMITS.youtubeDescriptionBytes,
      unit: 'bytes',
      tip: 'Emoji and non-Latin letters take more than one byte each.',
    },
  ];

  return (
    <div className="grid gap-8">
      <div className="rounded-[8px] border border-[#e5dfd5] bg-white p-5">
        <label
          className="block text-sm font-semibold text-[#151515]"
          htmlFor="caption-topic"
        >
          What is your video about?
        </label>
        <input
          id="caption-topic"
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
          placeholder="e.g. sourdough for beginners"
          className="mt-2 w-full rounded-[6px] border border-[#d9d4ca] bg-[#fbfaf7] px-4 py-3 text-[#151515] outline-none focus:border-[#151515]"
          maxLength={80}
        />
        <p className="mt-4 text-sm font-semibold text-[#151515]">
          Kind of video
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {VIDEO_TYPES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === type.id}
              onClick={() => setTypeId(item.id)}
              className={`rounded-full border px-4 py-2 text-sm font-semibold ${
                item.id === type.id
                  ? 'border-[#151515] bg-[#151515] text-white'
                  : 'border-[#d9d4ca] bg-white text-[#151515] hover:border-[#151515]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {!cleanTopic && (
        <p className="rounded-[8px] border border-dashed border-[#d9d4ca] px-5 py-4 text-sm text-[#78716c]">
          Add what your video is about and caption hooks and hashtags show up
          here.
        </p>
      )}

      {cleanTopic && (
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <h3 className="font-semibold text-[#151515]">Caption hooks</h3>
            <p className="mt-1 text-sm text-[#78716c]">
              Pick one to start your caption. Edit it so it sounds like you.
            </p>
            <ul className="mt-3 grid gap-2">
              {hooks.map((hook, index) => (
                <li key={hook}>
                  <button
                    type="button"
                    onClick={() => applyHook(hook, index)}
                    className="w-full rounded-[6px] border border-[#e5dfd5] bg-white px-4 py-3 text-left text-sm leading-6 text-[#3f3b35] hover:border-[#151515]"
                  >
                    {hook}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-[#151515]">Hashtags</h3>
            <p className="mt-1 text-sm text-[#78716c]">
              Tap to add or remove. Up to{' '}
              {POST0_CAPTION_LIMITS.instagramHashtags} for Instagram, 3 to 5 for
              TikTok and Shorts.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {hashtags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={chosen.includes(tag)}
                  onClick={() => toggle(tag)}
                  className={`rounded-full border px-3 py-1 text-sm ${
                    chosen.includes(tag)
                      ? 'border-[#151515] bg-[#f4f1ea] font-semibold text-[#151515]'
                      : 'border-[#d9d4ca] bg-white text-[#78716c]'
                  }`}
                >
                  #{tag}
                </button>
              ))}
            </div>
            <p className="mt-3 text-sm text-[#78716c]">
              Add one tag for the community that would care about this video,
              like #bakersofinstagram.
            </p>
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between gap-2">
          <label
            className="font-semibold text-[#151515]"
            htmlFor="caption-text"
          >
            Your caption
          </label>
          <button
            type="button"
            onClick={copy}
            disabled={!caption}
            className="inline-flex h-10 items-center rounded-full border border-[#151515] bg-[#151515] px-5 text-sm font-semibold text-white hover:bg-[#2a2723] disabled:border-[#d9d4ca] disabled:bg-white disabled:text-[#a8a29e] disabled:hover:bg-white"
          >
            {copied ? 'Copied' : 'Copy caption'}
          </button>
        </div>
        <textarea
          id="caption-text"
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          rows={7}
          placeholder="Type or paste a caption. Add a topic above to get hook ideas."
          className="mt-2 w-full rounded-[6px] border border-[#d9d4ca] bg-white px-4 py-3 leading-7 text-[#151515] outline-none focus:border-[#151515]"
        />
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {rows.map((row) => {
            const over = row.value > row.max;
            return (
              <li
                key={row.label}
                className={`rounded-[8px] border p-4 ${
                  over
                    ? 'border-[#f1c4c4] bg-[#fbebeb]'
                    : 'border-[#e5dfd5] bg-white'
                }`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span className="text-sm font-semibold text-[#151515]">
                    {row.label}
                  </span>
                  <span
                    className={`whitespace-nowrap text-sm ${
                      over ? 'font-semibold text-[#7f1d1d]' : 'text-[#625f58]'
                    }`}
                  >
                    {row.value.toLocaleString('en-US')} /{' '}
                    {row.max.toLocaleString('en-US')} {row.unit}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[#78716c]">{row.tip}</p>
              </li>
            );
          })}
        </ul>
        {tags > POST0_CAPTION_LIMITS.youtubeMaxHashtags && (
          <p
            role="alert"
            className="mt-4 rounded-[6px] bg-[#fbebeb] p-4 text-[#7f1d1d]"
          >
            YouTube ignores every hashtag on a video with more than{' '}
            {POST0_CAPTION_LIMITS.youtubeMaxHashtags}.
          </p>
        )}
      </div>
    </div>
  );
};
