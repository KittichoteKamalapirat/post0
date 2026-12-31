'use client';

import { FC, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  LaunchpadLogo,
  launchpadButtonClassName,
  launchpadCardClassName,
  launchpadChosenClassName,
  launchpadDay,
  launchpadHeadingClassName,
  launchpadOutlineClassName,
  launchpadTitleClassName,
} from '@post0/frontend/components/launchpad/launchpad.chrome';
import {
  useLaunchpadActions,
  useLaunchpadMine,
  useLaunchpadReview,
} from '@post0/frontend/components/launchpad/use.launchpad';
import { Post0CopyButton } from '@post0/frontend/components/post0-site/post0-copy-button';
import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import { useVariables } from '@post0/react/helpers/variable.context';
import {
  LAUNCHPAD_NAME,
  LAUNCHPAD_BADGE_SIZE,
  launchpadBadgeCode,
  LaunchpadMine,
  launchpadPost,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

type Launched = LaunchpadMine['products'][number];

const smallButton = `inline-flex h-[40px] px-[16px] text-[14px] ${launchpadOutlineClassName}`;

const statusOf = ({ state, week, votes }: Launched) => {
  const count = `${votes} ${votes === 1 ? 'vote' : 'votes'}`;
  return {
    waiting: `Goes live on Monday ${launchpadDay(week)}`,
    live: `Live now, ${count}`,
    over: `Launched on ${launchpadDay(week)}, ${count}`,
    hidden: `Taken off ${LAUNCHPAD_NAME}`,
  }[state];
};

const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

const postsFor = ({ name, tagline, description }: Launched, link: string) => ({
  x: {
    label: 'X',
    text: launchpadPost({ name, tagline }, link),
  },
  linkedin: {
    label: 'LinkedIn',
    text: `Today I am launching ${name}.\n\n${description}\n\nI would love to hear what you think: ${link}`,
  },
  threads: {
    label: 'Threads',
    text: `I made ${name}. ${sentence(
      tagline
    )}\n\nIt launches on ${LAUNCHPAD_NAME} today: ${link}`,
  },
});

const LaunchPosts: FC<{ product: Launched }> = ({ product }) => {
  const posts = postsFor(product, `${window.location.origin}/${product.slug}`);
  const { frontEndUrl } = useVariables();
  const [shown, setShown] = useState<keyof typeof posts>('x');
  const [edits, setEdits] = useState<Record<string, string>>({});
  const text = edits[shown] ?? posts[shown].text;

  return (
    <section className={`p-[18px] sm:p-[28px] ${launchpadCardClassName}`}>
      <h2 className={`text-[24px] leading-[1.15] ${launchpadHeadingClassName}`}>
        Your launch posts are ready
      </h2>
      <p className="mb-[20px] mt-[8px] text-[16px] leading-[1.45]">
        Change any words you like. Post them{' '}
        {product.state === 'waiting'
          ? `on ${launchpadDay(product.week)}, when your page is live.`
          : 'while your page is live.'}
      </p>
      <div
        role="group"
        aria-label="Choose a post"
        className="mb-[14px] flex flex-wrap gap-[8px]"
      >
        {Object.entries(posts).map(([key, { label }]) => (
          <button
            key={key}
            type="button"
            aria-pressed={shown === key}
            onClick={() => setShown(key as keyof typeof posts)}
            className={`inline-flex h-[48px] gap-[8px] pe-[18px] ps-[10px] text-[16px] ${
              shown === key
                ? launchpadChosenClassName
                : launchpadOutlineClassName
            }`}
          >
            <span aria-hidden="true">
              <PlatformIcon identifier={key} size={29} />
            </span>
            {label}
          </button>
        ))}
      </div>
      <textarea
        aria-label={`${posts[shown].label} post`}
        rows={9}
        value={text}
        onChange={(event) =>
          setEdits({ ...edits, [shown]: event.target.value })
        }
        className="w-full rounded-[16px] border border-post0-chevron bg-white px-[16px] py-[12px] text-[16px] leading-[1.5] outline-none focus-visible:border-post0-ink"
      />
      <div className="mt-[12px] flex flex-wrap items-center gap-[12px]">
        <Post0CopyButton
          text={text}
          label="Copy post"
          className="border-post0-chevron bg-white hover:bg-post0-hover"
        />
        <Link
          href={`${frontEndUrl}/launches?newPost=true&text=${encodeURIComponent(
            text
          )}`}
          target="_blank"
          className={`inline-flex h-9 px-4 text-sm ${launchpadButtonClassName}`}
        >
          Schedule in Post0
        </Link>
      </div>
      <p className="mt-[10px] text-[14px] text-post0-muted">
        Post0 opens with this post in it, and you pick the time. No channel in
        Post0 yet? Copy the post first, connect one, and paste it.
      </p>
    </section>
  );
};

const LaunchBadge: FC<{ product: Launched }> = ({ product }) => {
  const page = `${window.location.origin}/${product.slug}`;
  const code = launchpadBadgeCode(page);
  const section = useRef<HTMLElement>(null);

  // the emails link here, and the list was not loaded yet when the page was
  useEffect(() => {
    if (window.location.hash === '#badge') {
      section.current?.scrollIntoView?.();
    }
  }, []);

  return (
    <section
      ref={section}
      id="badge"
      className={`p-[18px] sm:p-[28px] ${launchpadCardClassName}`}
    >
      <h2 className={`text-[24px] leading-[1.15] ${launchpadHeadingClassName}`}>
        A badge for your site
      </h2>
      <p className="mb-[20px] mt-[8px] text-[16px] leading-[1.45]">
        Only if you like it. It links to the page of {product.name}, and shows
        your place when you end the week in the top three.
      </p>
      <img
        src={`${page}/badge.svg`}
        alt={`Launched on ${LAUNCHPAD_NAME}`}
        {...LAUNCHPAD_BADGE_SIZE}
      />
      <textarea
        aria-label="Code of the badge"
        rows={4}
        readOnly
        value={code}
        className="mt-[16px] w-full rounded-[16px] border border-post0-chevron bg-white px-[16px] py-[12px] font-mono font-normal text-[14px] leading-[1.5] outline-none [overflow-wrap:anywhere] focus-visible:border-post0-ink"
      />
      <Post0CopyButton
        text={code}
        label="Copy code"
        className="mt-[12px] border-post0-chevron bg-white hover:bg-post0-hover"
      />
    </section>
  );
};

export const LaunchpadMineList: FC<{ admin: boolean }> = ({ admin }) => {
  const added = useSearchParams().get('new');
  const mine = useLaunchpadMine();
  const all = useLaunchpadReview(admin);
  const { remove, review, signOut } = useLaunchpadActions();
  // a second press on the same button is the yes
  const [asked, setAsked] = useState('');
  const [problem, setProblem] = useState('');

  const products = mine.data?.products ?? [];
  const fresh = products.find(({ slug }) => slug === added);
  // the one the link is about comes first
  const sorted = fresh ? [fresh, ...products] : products;
  const latest = sorted.find(
    ({ state }) => state === 'waiting' || state === 'live'
  );
  // its page is not there before it is live
  const badged = sorted.find(
    ({ state }) => state === 'live' || state === 'over'
  );

  const act = async (work: Promise<object>) => {
    const answer = (await work) as { error?: string };
    setAsked('');
    setProblem(answer.error || '');
    await Promise.all([mine.mutate(), all.mutate()]);
  };

  const row = (product: Launched, buttons: React.ReactNode) => (
    <li
      key={product.id}
      className="flex flex-wrap items-center gap-[14px] border-b border-post0-line py-[16px] last:border-0"
    >
      <LaunchpadLogo product={product} className="h-[52px] w-[52px]" />
      <span className="min-w-[160px] flex-1 [overflow-wrap:anywhere]">
        <span className="launchpad-display block text-[18px]">
          {product.state === 'live' || product.state === 'over' ? (
            <Link
              href={`/${product.slug}`}
              className="underline underline-offset-2"
            >
              {product.name}
            </Link>
          ) : (
            product.name
          )}
        </span>
        <span className="block text-[15px] text-post0-muted">
          {statusOf(product)}
        </span>
      </span>
      <span className="flex gap-[8px]">{buttons}</span>
    </li>
  );

  return (
    <div className="mx-auto max-w-[680px] space-y-[32px] px-[16px] pb-[48px] pt-[36px]">
      <div>
        <h1 className={launchpadTitleClassName}>
          {fresh && fresh.state === 'waiting'
            ? `${fresh.name} launches on ${launchpadDay(fresh.week)}`
            : 'Your launches'}
        </h1>
        {fresh && fresh.state === 'waiting' && (
          <p className="mt-[14px] text-[18px] leading-[1.5]">
            We email you when it is live.
          </p>
        )}
      </div>

      {!!problem && (
        <p role="alert" className="font-[600] text-post0-accent">
          {problem}
        </p>
      )}
      {!!mine.error && (
        <p role="alert" className="text-[17px]">
          Your launches did not load.{' '}
          <button
            type="button"
            onClick={() => mine.mutate()}
            className="font-[600] underline"
          >
            Try again
          </button>
        </p>
      )}

      {!!latest && <LaunchPosts key={latest.id} product={latest} />}
      {!!badged && <LaunchBadge product={badged} />}

      {!!products.length && (
        <ul
          aria-label="Your launches"
          className={`px-[16px] ${launchpadCardClassName}`}
        >
          {products.map((product) =>
            row(
              product,
              product.state !== 'hidden' && (
                <button
                  type="button"
                  className={smallButton}
                  onClick={() =>
                    asked === product.id
                      ? act(remove(product.id))
                      : setAsked(product.id)
                  }
                >
                  {asked === product.id ? 'Yes, take it down' : 'Take down'}
                </button>
              )
            )
          )}
        </ul>
      )}
      {!!mine.data && !products.length && (
        <div>
          <p className="text-[18px]">You have not launched anything yet.</p>
          <Link
            href="/new"
            className={`mt-[20px] inline-flex h-[48px] px-[24px] text-[16px] ${launchpadButtonClassName}`}
          >
            Launch your product
          </Link>
        </div>
      )}

      {!!all.data && (
        <section>
          <h2 className={`text-[24px] ${launchpadHeadingClassName}`}>
            Everything coming up
          </h2>
          <p className="mt-[6px] text-[15px] text-post0-muted">
            Only admins see this. Hide spam, or put a product on this week’s
            list right away.
          </p>
          <ul
            aria-label="Everything coming up"
            className={`mt-[16px] px-[16px] ${launchpadCardClassName}`}
          >
            {all.data.products.map((product) =>
              row(
                product,
                <>
                  <a
                    href={product.url}
                    target="_blank"
                    rel="noreferrer"
                    className={smallButton}
                  >
                    Open
                  </a>
                  {product.state === 'waiting' && (
                    <button
                      type="button"
                      className={smallButton}
                      onClick={() => act(review(product.id, { now: true }))}
                    >
                      Launch now
                    </button>
                  )}
                  <button
                    type="button"
                    className={smallButton}
                    onClick={() =>
                      act(
                        review(product.id, {
                          hidden: product.state !== 'hidden',
                        })
                      )
                    }
                  >
                    {product.state === 'hidden' ? 'Show again' : 'Hide'}
                  </button>
                </>
              )
            )}
          </ul>
        </section>
      )}

      <button
        type="button"
        onClick={signOut}
        className="min-h-[44px] text-[15px] text-post0-muted underline hover:text-post0-ink"
      >
        Sign out
      </button>
    </div>
  );
};
