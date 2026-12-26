'use client';

import { useState } from 'react';
import { Post0CopyButton } from '@post0/frontend/components/post0-site/post0-copy-button';
import { INSTAGRAM_BIO_LIMIT } from '@post0/frontend/components/post0-site/post0-tools';

// Bio ideas built from the visitor's own words with a few proven shapes:
// who you are, what followers get, and one thing to do next. Nothing is sent
// anywhere.
type BioInput = {
  who: string;
  what: string;
  proof: string;
  action: string;
  emoji: boolean;
};

const lines = (...parts: (string | false)[]) =>
  parts.filter((part): part is string => !!part && !!part.trim()).join('\n');

const capital = (value: string) =>
  value ? value[0].toUpperCase() + value.slice(1) : value;

export const buildInstagramBios = ({
  who,
  what,
  proof,
  action,
  emoji,
}: BioInput) => {
  const w = who.trim();
  const t = what.trim();
  const p = proof.trim();
  const a = action.trim();
  if (!w && !t) return [];
  const e = (mark: string) => (emoji ? `${mark} ` : '');
  return [
    lines(
      capital(w),
      t && `${e('📌')}${capital(t)}`,
      p && `${e('✨')}${capital(p)}`,
      a && `${e('👇')}${capital(a)}`
    ),
    lines(
      t && `${capital(t)}${w ? `, from a ${w.toLowerCase()}` : ''}.`,
      a && `${e('👇')}${capital(a)}`
    ),
    lines(
      w && `${e('👋')}Hi, I'm a ${w.toLowerCase()}.`,
      t && `I share ${t.toLowerCase()}.`,
      a && capital(a)
    ),
    lines(
      `${capital(w || t)}${p ? ` · ${p}` : ''}`,
      t && w && `${e('→')}${capital(t)}`,
      a && `${e('🔗')}${capital(a)}`
    ),
    lines(
      t && `${e('💡')}${capital(t)}`,
      w && `${e('🙋')}${capital(w)}`,
      p && `${e('🏆')}${capital(p)}`,
      a && `${e('⬇️')}${capital(a)}`
    ),
  ].filter((bio, index, all) => bio && all.indexOf(bio) === index);
};

const bioLength = (bio: string) => Array.from(bio).length;

const inputClassName =
  'mt-2 w-full rounded-[8px] border border-[#d9d4ca] bg-white p-4 text-base text-[#151515] focus:border-[#151515] focus:outline-none';

const Field = ({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) => (
  <label className="block">
    <span className="text-sm font-semibold text-[#151515]">{label}</span>
    <input
      type="text"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      className={inputClassName}
    />
  </label>
);

export const InstagramBioGenerator = () => {
  const [who, setWho] = useState('');
  const [what, setWhat] = useState('');
  const [proof, setProof] = useState('');
  const [action, setAction] = useState('');
  const [emoji, setEmoji] = useState(true);
  const bios = buildInstagramBios({ who, what, proof, action, emoji });

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-2">
        <Field
          label="Who you are"
          value={who}
          onChange={setWho}
          placeholder="Home cook and dad of two"
        />
        <Field
          label="What people get from following you"
          value={what}
          onChange={setWhat}
          placeholder="15-minute dinners for busy weeknights"
        />
        <Field
          label="Something that makes you credible (optional)"
          value={proof}
          onChange={setProof}
          placeholder="300+ recipes tested"
        />
        <Field
          label="What should visitors do next? (optional)"
          value={action}
          onChange={setAction}
          placeholder="Free meal plan below"
        />
      </div>
      <label className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#151515]">
        <input
          type="checkbox"
          checked={emoji}
          onChange={(event) => setEmoji(event.target.checked)}
          className="h-4 w-4"
        />
        Add emoji
      </label>

      {bios.length ? (
        <ul className="mt-6 grid gap-4 md:grid-cols-2">
          {bios.map((bio) => {
            const length = bioLength(bio);
            const over = length > INSTAGRAM_BIO_LIMIT;
            return (
              <li
                key={bio}
                className="flex flex-col rounded-[12px] border border-[#e5dfd5] bg-white p-5"
              >
                <p className="flex-1 whitespace-pre-line break-words leading-7 text-[#151515]">
                  {bio}
                </p>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <span
                    className={`text-sm ${
                      over ? 'font-semibold text-[#b91c1c]' : 'text-[#625f58]'
                    }`}
                  >
                    {length} / {INSTAGRAM_BIO_LIMIT}
                    {over && ' (too long, shorten a line)'}
                  </span>
                  <Post0CopyButton
                    text={bio}
                    className="border-[#d9d4ca] bg-white text-[#151515] hover:border-[#151515]"
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-6 rounded-[12px] border border-dashed border-[#d9d4ca] p-5 text-sm text-[#625f58]">
          Fill in the first two boxes to see bio ideas.
        </p>
      )}
    </div>
  );
};
