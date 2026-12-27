'use client';

import { FC, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import Link from 'next/link';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import { useVariables } from '@post0/react/helpers/variable.context';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
import {
  BigNumber,
  BigNumbers,
  Fold,
  Folds,
  foldTextClassName,
  ResultCard,
  ResultHeadline,
  resultRowsClassName,
} from '@post0/frontend/components/design/result';
import { seen, Working } from '@post0/frontend/components/design/working';
import {
  ChannelPicker,
  ConnectChannel,
} from '@post0/frontend/components/tools/channel.picker';
import { useWhatNext } from '@post0/frontend/components/tools/use.tools';
import type {
  GradeChannel,
  NextMark,
  NextPost,
  WhatNext as Answer,
} from '@post0/frontend/components/tools/tools.types';

const MARKS = ['repeat', 'newHook', 'stop'] as const;

// What each mark is called, and what to do with the posts that have it
const useMarks = (): Record<NextMark, { name: string; advice: string }> => {
  const t = useT();
  return {
    repeat: {
      name: t('next_repeat', 'Repeat'),
      advice: t(
        'next_repeat_advice',
        'Far more views than usual. Make it again with a new topic, and keep the format the same.'
      ),
    },
    newHook: {
      name: t('next_new_hook', 'New hook'),
      advice: t(
        'next_new_hook_advice',
        'Few people saw it, but those who did sent it on. Keep the post and change the first line.'
      ),
    },
    stop: {
      name: t('next_stop', 'Stop'),
      advice: t(
        'next_stop_advice',
        'Few views and few shares. Leave this format and try another one.'
      ),
    },
  };
};

const MARK_COLORS: Record<NextMark, string> = {
  repeat: 'bg-[#e6f6ef] text-post0-green-ink',
  newHook: 'bg-[#fbefd2] text-[#6b4a00]',
  stop: 'bg-[#fbe4e2] text-[#8f1d24]',
};

const PostRow: FC<{ post: NextPost }> = ({ post }) => {
  const t = useT();
  const marks = useMarks();
  const title = post.hook || t('next_no_words', 'A post without words');
  return (
    <li className="flex items-center gap-[14px] py-[14px]">
      <div className="min-w-0 flex-1">
        <a
          href={post.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[16px] leading-[1.35] font-[600] underline-offset-2 hover:underline [overflow-wrap:anywhere]"
        >
          {title}
        </a>
        <p className="mt-[2px] text-[13px] text-post0-muted">
          {new Date(post.publishDate).toLocaleDateString(undefined, {
            day: 'numeric',
            month: 'short',
          })}
          {' · '}
          {t('next_views', '{{views}} views', {
            views: post.views.toLocaleString(),
          })}
          {post.shares === null
            ? null
            : ` · ${t('next_shares', '{{shares}} shares per 1,000 views', {
                shares: post.shares.toLocaleString(),
              })}`}
        </p>
      </div>
      {post.mark && (
        <span
          className={clsx(
            'shrink-0 min-w-[84px] px-[12px] py-[6px] rounded-full text-center text-[13px] font-[600]',
            MARK_COLORS[post.mark]
          )}
        >
          {marks[post.mark].name}
        </span>
      )}
    </li>
  );
};

export const WhatNext: FC<{
  channels: GradeChannel[];
  platforms: string[];
  onTestHook: () => void;
}> = ({ channels, platforms, onTestHook }) => {
  const t = useT();
  const toaster = useToaster();
  const whatNext = useWhatNext();
  const marks = useMarks();
  const { createEnabled } = useVariables();
  const [picked, setPicked] = useState<string>();
  const [working, setWorking] = useState(false);
  // the answer keeps its channel, the list can change under it
  const [result, setResult] = useState<
    (Answer & { channel: GradeChannel }) | null
  >(null);
  // the result takes the place of the form, a screen reader is taken to it
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    resultRef.current?.focus();
  }, [result]);

  const channel = channels.find(({ id }) => id === picked) ?? channels[0];

  const run = async () => {
    setWorking(true);
    const { data, error } = await seen(whatNext(channel.id));
    setWorking(false);
    if (!data) {
      toaster.show(
        error || t('next_failed', 'Could not read this channel. Try again.'),
        'warning'
      );
      return;
    }
    setResult({ ...data, channel });
  };

  const heading = (
    <>
      <h2 className="mb-[8px] text-center text-[32px] leading-[1.15] font-[700] tracking-[-0.03em] mobile:text-[26px]">
        {t('next_title', 'What should you post next?')}
      </h2>
      <p className="mb-[20px] text-center text-[15px] text-post0-muted">
        {t(
          'next_subtitle',
          'See which posts to repeat, which need a new hook and which to stop.'
        )}
      </p>
    </>
  );

  const how = (
    <p className={foldTextClassName}>
      {t(
        'next_how',
        'Post0 reads up to 30 posts you published with Post0 in the last 90 days. The last 3 days are left out, because those posts are still getting views. Each post is held against your own channel. Repeat has at least 2 times your usual views, and 1,000 or more. New hook has fewer views than usual, but at least 5 shares and 1.5 times your usual share rate. Stop has half your usual views or less, and no more shares than usual. These are Post0 rules of thumb, not numbers from the platform. No AI is used and your numbers stay in Post0.'
      )}
    </p>
  );

  if (!channels.length) {
    return (
      <div>
        {heading}
        <ConnectChannel>
          {t(
            'next_no_channels',
            'Connect a channel first. This works for these for now: {{platforms}}.',
            { platforms: platforms.join(', ') }
          )}
        </ConnectChannel>
      </div>
    );
  }

  if (result) {
    const inMark = (mark: NextMark | null) =>
      result.posts.filter((post) => post.mark === mark);
    // the posts come with the most views first
    const [best] = inMark('repeat');
    const [hidden] = inMark('newHook');
    const first = best || hidden;
    const marked = MARKS.flatMap(inMark);
    const again = !!best?.hook && createEnabled;
    const unclear = inMark(null);
    const title = first?.hook || t('next_no_words', 'A post without words');
    const mainClassName = `${pillPrimaryClassName} flex w-full max-w-[420px] mx-auto min-h-[56px] px-[20px] text-[17px]`;
    return (
      <div
        ref={resultRef}
        tabIndex={-1}
        className="max-w-[760px] mx-auto flex flex-col gap-[28px] outline-none"
      >
        <div className="flex flex-col gap-[10px] text-center">
          <p className="text-[15px] text-post0-muted [overflow-wrap:anywhere]">
            {result.channel.name}
          </p>
          <ResultHeadline>
            {result.missing
              ? t('next_too_few', 'Too early to tell')
              : best
              ? t('next_do_repeat', 'Make another one like “{{hook}}”', {
                  hook: title,
                  interpolation: { escapeValue: false },
                })
              : hidden
              ? t('next_do_new_hook', 'Post “{{hook}}” again with a new hook', {
                  hook: title,
                  interpolation: { escapeValue: false },
                })
              : t(
                  'next_do_new',
                  'No post stands out yet. Try a format you have not used before.'
                )}
          </ResultHeadline>
          {result.missing > 0 && (
            <p className="text-[15px] leading-[1.45] text-post0-muted">
              {t(
                'next_missing',
                'Post0 needs 10 posts that are at least 3 days old to know what is usual for you. It found {{found}}.',
                { found: result.posts.length }
              )}
            </p>
          )}
        </div>
        {best && result.usual.views > 0 && (
          <BigNumbers>
            <BigNumber
              value={t('next_times', '{{times}}x', {
                times: (
                  Math.round((best.views / result.usual.views) * 10) / 10
                ).toLocaleString(),
              })}
              label={t('next_times_label', 'your usual views')}
              className="text-post0-score-good"
            />
          </BigNumbers>
        )}
        {again && (
          <Link
            href={`/create?format=tips&idea=${encodeURIComponent(
              best.hook.slice(0, 500).replace(/\p{Surrogate}/gu, '')
            )}&write=1`}
            prefetch={false}
            className={mainClassName}
          >
            {t('next_make_another', 'Make another one')}
          </Link>
        )}
        {!!hidden && (
          <button
            type="button"
            onClick={onTestHook}
            className={
              again
                ? `${pillOutlineClassName} inline-flex self-center h-[44px] px-[20px] text-[14px]`
                : mainClassName
            }
          >
            {t('next_test_hook', 'Test a new hook')}
          </button>
        )}
        {marked.length > 0 && (
          <ResultCard title={t('next_your_posts', 'Your posts')}>
            <ul className={resultRowsClassName}>
              {marked.map((post) => (
                <PostRow key={post.id} post={post} />
              ))}
            </ul>
          </ResultCard>
        )}
        <Folds>
          {unclear.length > 0 && (
            <Fold
              title={
                result.missing
                  ? t('next_your_posts', 'Your posts')
                  : t('next_usual', 'No clear sign')
              }
              aside={unclear.length}
            >
              <ul className="divide-y divide-post0-hair">
                {unclear.map((post) => (
                  <PostRow key={post.id} post={post} />
                ))}
              </ul>
            </Fold>
          )}
          <Fold title={t('how_this_works', 'How this works')}>
            <div className={foldTextClassName}>
              {MARKS.map((mark) => (
                <p key={mark}>
                  <span className="font-[600] text-post0-ink">
                    {marks[mark].name}
                  </span>
                  {': '}
                  {marks[mark].advice}
                </p>
              ))}
              {!result.missing && (
                <p>
                  {t(
                    'next_usual_numbers',
                    'Usual for this channel: {{views}} views a post, and {{shares}} shares per 1,000 views.',
                    {
                      views: result.usual.views.toLocaleString(),
                      shares: result.usual.shares.toLocaleString(),
                    }
                  )}
                </p>
              )}
              {result.unread > 0 && (
                <p>
                  {t(
                    'next_unread',
                    'Posts left out because the platform gave no numbers: {{count}}.',
                    { count: result.unread }
                  )}
                </p>
              )}
              {how}
            </div>
          </Fold>
        </Folds>
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setResult(null)}
            className={`${pillOutlineClassName} inline-flex h-[44px] px-[20px] text-[14px]`}
          >
            {t('next_another', 'Check another channel')}
          </button>
        </div>
      </div>
    );
  }

  if (working) {
    return (
      <Working
        steps={[
          t('next_step_read', 'Reading your posts'),
          t('next_step_usual', 'Working out what is usual for you'),
          t('next_step_compare', 'Holding each post against it'),
        ]}
      />
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (channel) {
          void run();
        }
      }}
    >
      {heading}
      <div className="max-w-[760px] mx-auto flex flex-col gap-[16px]">
        <ChannelPicker
          channels={channels}
          picked={channel}
          onPick={setPicked}
        />
        <div className="flex flex-wrap items-center gap-[8px]">
          <button
            type="submit"
            disabled={!channel}
            className={`${pillPrimaryClassName} inline-flex ms-auto h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {t('next_run', 'Show me what to post')}
          </button>
        </div>
        <Folds>
          <Fold title={t('how_this_works', 'How this works')}>{how}</Fold>
        </Folds>
      </div>
    </form>
  );
};
