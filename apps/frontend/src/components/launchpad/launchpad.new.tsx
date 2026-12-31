'use client';

import { FC, FormEvent, ReactNode, useEffect, useId, useState } from 'react';
import clsx from 'clsx';
import {
  launchpadButtonClassName,
  launchpadCardClassName,
  launchpadChosenClassName,
  launchpadOutlineClassName,
  launchpadTitleClassName,
} from '@post0/frontend/components/launchpad/launchpad.chrome';
import {
  LaunchpadForm,
  signInFor,
  useLaunchpadActions,
} from '@post0/frontend/components/launchpad/use.launchpad';
import { Post0CopyButton } from '@post0/frontend/components/post0-site/post0-copy-button';
import { getMcpUrl } from '@post0/frontend/components/public-api/public.component';
import {
  LAUNCHPAD_CATEGORIES,
  LAUNCHPAD_LENGTHS,
  LAUNCHPAD_NAME,
  LAUNCHPAD_PRICES,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

// Kept in this browser until the launch, so signing in loses nothing
const DRAFT = 'launchpad-draft';

const EMPTY: LaunchpadForm = {
  url: '',
  name: '',
  tagline: '',
  description: '',
  logo: '',
  picture: '',
  categories: [],
  price: '',
  makerName: '',
  makerX: '',
  storeUrl: '',
  videoUrl: '',
  offer: '',
  story: '',
};

const NEEDED: [keyof LaunchpadForm, string][] = [
  ['url', 'Add the link to your product.'],
  ['name', 'Add the name of your product.'],
  ['tagline', 'Add a short line that says what it does.'],
  ['description', 'Add a description.'],
  ['categories', 'Pick a category.'],
  ['price', 'Pick a price.'],
];

const WAYS = { link: 'From a link', hand: 'By hand', ai: 'Ask your AI' };
type Way = keyof typeof WAYS;

const inputClassName =
  'w-full rounded-[16px] border border-post0-chevron bg-white px-[16px] py-[12px] text-[16px] text-post0-ink placeholder:text-post0-placeholder focus-visible:border-post0-ink focus-visible:ring-1 focus-visible:ring-post0-ink';

const Field: FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  max?: number;
  rows?: number;
  optional?: boolean;
  placeholder?: string;
  inputMode?: 'url' | 'text';
}> = ({ label, value, onChange, max, rows, optional, ...input }) => {
  const id = useId();
  const props = {
    id,
    value,
    maxLength: max,
    className: clsx(inputClassName, !!rows && 'leading-[1.5]'),
    ...input,
  };
  return (
    <div>
      <div className="mb-[8px] flex justify-between gap-[12px] text-[15px]">
        <label htmlFor={id} className="font-[700]">
          {label}
        </label>
        <span className="tabular-nums text-post0-muted">
          {optional ? 'optional' : !!max && `${value.length}/${max}`}
        </span>
      </div>
      {rows ? (
        <textarea
          {...props}
          rows={rows}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          {...props}
          type="text"
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
};

const Group: FC<{ label: string; hint?: string; children: ReactNode }> = ({
  label,
  hint,
  children,
}) => (
  <fieldset>
    <legend className="mb-[8px] flex w-full justify-between gap-[12px] text-[15px]">
      <span className="font-[700]">{label}</span>
      <span className="text-post0-muted">{hint}</span>
    </legend>
    <div className="flex flex-wrap gap-[8px]">{children}</div>
  </fieldset>
);

const Choice: FC<{ on: boolean; onClick: () => void; children: ReactNode }> = ({
  on,
  onClick,
  children,
}) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={`inline-flex h-[44px] px-[16px] text-[15px] ${
      on ? launchpadChosenClassName : launchpadOutlineClassName
    }`}
  >
    {children}
  </button>
);

const Picture: FC<{
  label: string;
  path: string;
  busy: boolean;
  signedIn: boolean;
  className: string;
  onFile: (file?: File) => void;
  onRemove: () => void;
}> = ({ label, path, busy, signedIn, className, onFile, onRemove }) => (
  <div className="flex flex-col items-start gap-[4px]">
    <label
      className={clsx(
        'flex h-[96px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[16px] bg-white text-[14px] focus-within:ring-2 focus-within:ring-post0-ink',
        path
          ? 'border border-post0-line'
          : 'border-2 border-dashed border-post0-chevron',
        className
      )}
      onClick={(event) => {
        // files are kept with an account
        if (!signedIn) {
          event.preventDefault();
          onFile();
        }
      }}
    >
      {busy ? (
        'Loading…'
      ) : path ? (
        <img src={path} alt={label} className="h-full w-full object-cover" />
      ) : (
        `Add ${label.toLowerCase()}`
      )}
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        aria-label={`${path ? 'Change' : 'Add'} ${label.toLowerCase()}`}
        className="sr-only"
        onChange={(event) => {
          onFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
    </label>
    {!!path && (
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label.toLowerCase()}`}
        className="min-h-[32px] text-[14px] text-post0-muted underline hover:text-post0-ink"
      >
        Remove
      </button>
    )}
  </div>
);

const AskAi: FC<{ mcpBase: string }> = ({ mcpBase }) => {
  const address = getMcpUrl(mcpBase);
  const ask = `Launch my product on ${LAUNCHPAD_NAME}: https://`;
  return (
    <ol className="list-decimal space-y-[24px] ps-[22px] text-[17px] leading-[1.5]">
      {[
        {
          text: 'Add this address as a connector in Claude or ChatGPT, and sign in to Post0.',
          code: address,
        },
        { text: 'Tell it which product to launch.', code: ask },
      ].map(({ text, code }) => (
        <li key={code}>
          {text}
          <span className="mt-[8px] flex items-center gap-[8px]">
            <code className="flex min-h-[48px] min-w-0 flex-1 items-center rounded-[16px] border border-post0-line bg-white px-[12px] text-[14px] [overflow-wrap:anywhere]">
              {code}
            </code>
            <Post0CopyButton
              text={code}
              className="border-post0-chevron bg-white hover:bg-post0-hover"
            />
          </span>
        </li>
      ))}
      <li>
        It reads your page, shows you what it wants to send, and launches when
        you say yes.
      </li>
    </ol>
  );
};

export const LaunchpadNew: FC<{ signedIn: boolean; mcpBase: string }> = ({
  signedIn,
  mcpBase,
}) => {
  const { read, launch, upload } = useLaunchpadActions();
  const [way, setWay] = useState<Way>('link');
  const [form, setForm] = useState(EMPTY);
  // the website the form was filled in from
  const [filled, setFilled] = useState('');
  const [busy, setBusy] = useState<'read' | 'launch' | 'logo' | 'picture'>();
  const [problem, setProblem] = useState('');

  const put = (change: Partial<LaunchpadForm>) => {
    setProblem('');
    setForm((now) => ({ ...now, ...change }));
  };

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT) || 'null');
      if (saved?.form) {
        setForm({ ...EMPTY, ...saved.form });
        setFilled(saved.filled || '');
        setWay(saved.filled ? 'link' : 'hand');
      }
    } catch {
      /** a draft that cannot be read is no draft **/
    }
  }, []);

  const signIn = () => {
    localStorage.setItem(DRAFT, JSON.stringify({ form, filled }));
    signInFor('/new');
  };

  const readLink = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.url.trim()) {
      setProblem('Add the link to your product.');
      return;
    }
    setBusy('read');
    setProblem('');
    const answer = await read(form.url);
    setBusy(undefined);
    if ('data' in answer) {
      const { logo, picture, price, ...draft } = answer.data;
      put({
        ...draft,
        logo: logo ?? '',
        picture: picture ?? '',
        // most pages do not say, and the maker may have picked one already
        ...(price ? { price } : {}),
      });
      setFilled(new URL(draft.url).hostname.replace(/^www\./, ''));
    } else {
      setProblem(answer.error);
    }
  };

  const addPicture = async (kind: 'logo' | 'picture', file?: File) => {
    if (!signedIn) {
      signIn();
      return;
    }
    if (!file) {
      return;
    }
    setBusy(kind);
    const answer = await upload(file);
    setBusy(undefined);
    if ('data' in answer) {
      put({ [kind]: answer.data.path });
    } else {
      setProblem(answer.error);
    }
  };

  const pickCategory = (category: string) =>
    put({
      categories: form.categories.includes(category)
        ? form.categories.filter((other) => other !== category)
        : // one more than allowed takes the place of the last one
          [
            ...form.categories.slice(0, LAUNCHPAD_LENGTHS.categories - 1),
            category,
          ],
    });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const missing = NEEDED.find(([key]) => !form[key].length);
    if (missing) {
      setProblem(missing[1]);
      return;
    }
    if (!signedIn) {
      signIn();
      return;
    }
    setBusy('launch');
    setProblem('');
    const answer = await launch(form);
    if ('data' in answer) {
      localStorage.removeItem(DRAFT);
      window.location.href = `/mine?new=${answer.data.slug}`;
      return;
    }
    setBusy(undefined);
    setProblem(answer.error);
  };

  const note = (
    <p
      role="alert"
      className={clsx(
        'text-[16px] font-[700] text-post0-accent',
        !problem && 'hidden'
      )}
    >
      {problem}
    </p>
  );
  const picture = (kind: 'logo' | 'picture', label: string, size: string) => (
    <Picture
      label={label}
      path={form[kind]}
      busy={busy === kind}
      signedIn={signedIn}
      className={size}
      onFile={(file) => addPicture(kind, file)}
      onRemove={() => put({ [kind]: '' })}
    />
  );
  const text = (
    key: Exclude<keyof LaunchpadForm, 'categories'>,
    label: string,
    more: object = {}
  ) => (
    <Field
      label={label}
      value={form[key]}
      onChange={(value) => put({ [key]: value })}
      {...more}
    />
  );

  return (
    <div className="mx-auto max-w-[640px] px-[16px] pb-[48px] pt-[36px]">
      <h1 className={launchpadTitleClassName}>Launch your product</h1>
      <div
        role="group"
        aria-label="How to fill in the form"
        className="mb-[28px] mt-[22px] flex gap-[4px] rounded-full bg-white p-[4px]"
      >
        {Object.entries(WAYS).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={way === key}
            onClick={() => {
              setWay(key as Way);
              setProblem('');
            }}
            className={clsx(
              'h-[46px] flex-1 rounded-full px-[6px] text-[15px] font-[700] focus-visible:ring-2 focus-visible:ring-post0-ink',
              way === key
                ? 'bg-post0-ink text-white'
                : 'text-post0-muted hover:text-post0-ink'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {way === 'ai' && <AskAi mcpBase={mcpBase} />}

      {way === 'link' && !filled && (
        <form onSubmit={readLink} className="space-y-[20px]">
          {text('url', 'Your website or store link', {
            placeholder: 'yourproduct.com',
            inputMode: 'url',
          })}
          <p className="text-[15px] text-post0-muted">
            We read the page and fill in the form for you. You check it before
            anything is sent.
          </p>
          {note}
          <button
            type="submit"
            disabled={busy === 'read'}
            className={`flex h-[48px] w-full text-[16px] ${launchpadButtonClassName}`}
          >
            {busy === 'read' ? 'Reading your page…' : 'Fill in the form'}
          </button>
        </form>
      )}

      {(way === 'hand' || (way === 'link' && !!filled)) && (
        <form onSubmit={submit} className="space-y-[24px]">
          {way === 'link' ? (
            <p
              role="status"
              className={`px-[16px] py-[14px] text-[16px] leading-[1.45] ${launchpadCardClassName}`}
            >
              We filled this in from <strong>{filled}</strong>. Please check it.{' '}
              <button
                type="button"
                onClick={() => {
                  setForm(EMPTY);
                  setFilled('');
                }}
                className="font-[700] underline"
              >
                Use another link
              </button>
            </p>
          ) : (
            text('url', 'Website or store link', {
              placeholder: 'yourproduct.com',
              inputMode: 'url',
            })
          )}
          {text('name', 'Name', { max: LAUNCHPAD_LENGTHS.name })}
          {text('tagline', 'What it does, in one line', {
            max: LAUNCHPAD_LENGTHS.tagline,
          })}
          {text('description', 'Description', {
            max: LAUNCHPAD_LENGTHS.description,
            rows: 5,
          })}
          <Group label="Logo and picture" hint="optional">
            {picture('logo', 'Logo', 'w-[96px]')}
            {picture('picture', 'Picture', 'w-[170px]')}
          </Group>
          <Group
            label="Category"
            hint={`up to ${LAUNCHPAD_LENGTHS.categories}`}
          >
            {LAUNCHPAD_CATEGORIES.map((category) => (
              <Choice
                key={category}
                on={form.categories.includes(category)}
                onClick={() => pickCategory(category)}
              >
                {category}
              </Choice>
            ))}
          </Group>
          <Group label="Price">
            {Object.entries(LAUNCHPAD_PRICES).map(([key, label]) => (
              <Choice
                key={key}
                on={form.price === key}
                onClick={() => put({ price: key })}
              >
                {label}
              </Choice>
            ))}
          </Group>
          <details className="group border-y border-[#0d4a5e33]">
            <summary className="flex min-h-[56px] cursor-pointer items-center justify-between text-[16px] font-[700] focus-visible:ring-2 focus-visible:ring-post0-ink">
              Add more, if you like
              <span
                aria-hidden="true"
                className="text-[24px] font-[400] group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <div className="space-y-[24px] pb-[24px] pt-[8px]">
              {text('makerName', 'Your name', {
                max: LAUNCHPAD_LENGTHS.makerName,
                optional: true,
              })}
              {text('makerX', 'Your X name', {
                optional: true,
                placeholder: '@you',
              })}
              {text('storeUrl', 'App store link', {
                optional: true,
                inputMode: 'url',
                placeholder: 'https://',
              })}
              {text('videoUrl', 'Video link', {
                optional: true,
                inputMode: 'url',
                placeholder: 'https://',
              })}
              {text('offer', 'Launch offer', {
                max: LAUNCHPAD_LENGTHS.offer,
                optional: true,
                placeholder: '20% off with LAUNCH20',
              })}
              {text('story', 'Why you made it', {
                max: LAUNCHPAD_LENGTHS.story,
                optional: true,
                rows: 4,
              })}
            </div>
          </details>
          {note}
          <button
            type="submit"
            disabled={!!busy}
            className={`flex h-[52px] w-full text-[16px] ${launchpadButtonClassName}`}
          >
            {busy === 'launch'
              ? 'Sending…'
              : signedIn
              ? 'Launch next Monday'
              : 'Sign in to launch'}
          </button>
          <p className="text-center text-[15px] text-post0-muted">
            Free. It goes live on Monday, and we email you when it does.
          </p>
        </form>
      )}
    </div>
  );
};
