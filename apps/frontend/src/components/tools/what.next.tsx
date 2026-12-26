'use client';

import { FC, useEffect, useRef, useState } from 'react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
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

const GROUPS = ['repeat', 'newHook', 'stop', 'usual'] as const;
type Group = NextMark | 'usual';

// What each mark is called, and what to do with the posts that have it
const useGroups = (): Record<Group, { name: string; advice: string }> => {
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
    usual: {
      name: t('next_usual', 'No clear sign'),
      advice: t(
        'next_usual_advice',
        'These fit none of the three. Leave them as they are.'
      ),
    },
  };
};

const PostRow: FC<{ post: NextPost }> = ({ post }) => {
  const t = useT();
  const title = post.hook || t('next_no_words', 'A post without words');
  return (
    <li className="flex items-center gap-[14px] p-[14px] rounded-[16px] bg-white border border-post0-line mobile:flex-col mobile:items-stretch mobile:gap-[8px]">
      <div className="min-w-0 flex-1">
        <a
          href={post.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[15px] leading-[1.35] font-[600] underline-offset-2 hover:underline [overflow-wrap:anywhere]"
        >
          {title}
        </a>
        <p className="mt-[2px] text-[13px] text-post0-muted">
          {new Date(post.publishDate).toLocaleDateString(undefined, {
            day: 'numeric',
            month: 'short',
          })}
        </p>
      </div>
      <p className="shrink-0 text-end text-[14px] leading-[1.4] mobile:text-start">
        <span className="font-[600]">
          {t('next_views', '{{views}} views', {
            views: post.views.toLocaleString(),
          })}
        </span>
        {post.shares === null ? null : (
          <span className="block text-post0-muted">
            {t('next_shares', '{{shares}} shares per 1,000 views', {
              shares: post.shares.toLocaleString(),
            })}
          </span>
        )}
      </p>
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
  const groups = useGroups();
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
    const { data, error } = await whatNext(channel.id);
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
    <p className="text-[13px] leading-[1.45] text-post0-muted">
      {t(
        'next_how',
        'How this works: Post0 reads up to 30 posts you published with Post0 in the last 90 days. The last 3 days are left out, because those posts are still getting views. Each post is held against your own channel. Repeat has at least 2 times your usual views, and 1,000 or more. New hook has fewer views than usual, but at least 5 shares and 1.5 times your usual share rate. Stop has half your usual views or less, and no more shares than usual. These are Post0 rules of thumb, not numbers from the platform. No AI is used and your numbers stay in Post0.'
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
    const inGroup = (group: Group) =>
      result.posts.filter(({ mark }) => (mark ?? 'usual') === group);
    // the posts come with the most views first
    const [best] = inGroup('repeat');
    const [hidden] = inGroup('newHook');
    return (
      <div
        ref={resultRef}
        tabIndex={-1}
        className="max-w-[760px] mx-auto flex flex-col gap-[24px] outline-none"
      >
        <div className="p-[20px] rounded-[18px] bg-white border border-post0-line">
          <p className="text-[14px] text-post0-muted [overflow-wrap:anywhere]">
            {result.channel.name}
          </p>
          <h2 className="mt-[4px] text-[22px] leading-[1.25] font-[700] [overflow-wrap:anywhere]">
            {result.missing
              ? t('next_too_few', 'Too early to tell')
              : best
              ? t('next_do_repeat', 'Make another one like “{{hook}}”', {
                  hook: best.hook || t('next_no_words', 'A post without words'),
                  interpolation: { escapeValue: false },
                })
              : hidden
              ? t('next_do_new_hook', 'Post “{{hook}}” again with a new hook', {
                  hook:
                    hidden.hook || t('next_no_words', 'A post without words'),
                  interpolation: { escapeValue: false },
                })
              : t(
                  'next_do_new',
                  'No post stands out yet. Try a format you have not used before.'
                )}
          </h2>
          <p className="mt-[8px] text-[14px] leading-[1.4] text-post0-muted">
            {result.missing
              ? t(
                  'next_missing',
                  'Post0 needs 10 posts that are at least 3 days old to know what is usual for you. It found {{found}}.',
                  { found: result.posts.length }
                )
              : t(
                  'next_usual_numbers',
                  'Usual for this channel: {{views}} views a post, and {{shares}} shares per 1,000 views.',
                  {
                    views: result.usual.views.toLocaleString(),
                    shares: result.usual.shares.toLocaleString(),
                  }
                )}
          </p>
          {result.unread ? (
            <p className="mt-[4px] text-[14px] leading-[1.4] text-post0-muted">
              {t(
                'next_unread',
                'Posts left out because the platform gave no numbers: {{count}}.',
                { count: result.unread }
              )}
            </p>
          ) : null}
        </div>
        {result.missing ? (
          result.posts.length ? (
            <ul className="flex flex-col gap-[10px]">
              {result.posts.map((post) => (
                <PostRow key={post.id} post={post} />
              ))}
            </ul>
          ) : null
        ) : (
          GROUPS.filter((group) => inGroup(group).length).map((group) => (
            <section key={group} aria-labelledby={`next-${group}`}>
              <h3 id={`next-${group}`} className="text-[18px] font-[700]">
                {groups[group].name}
              </h3>
              <p className="mt-[2px] mb-[12px] text-[14px] leading-[1.4] text-post0-muted">
                {groups[group].advice}
                {group === 'repeat' && inGroup(group).length > 1
                  ? ` ${t(
                      'next_compare',
                      'Put these next to each other: what they share is what works.'
                    )}`
                  : null}
              </p>
              <ul className="flex flex-col gap-[10px]">
                {inGroup(group).map((post) => (
                  <PostRow key={post.id} post={post} />
                ))}
              </ul>
              {group === 'newHook' ? (
                <button
                  type="button"
                  onClick={onTestHook}
                  className={`${pillOutlineClassName} mt-[12px] inline-flex h-[44px] px-[20px] text-[14px] mobile:w-full`}
                >
                  {t('next_test_hook', 'Test a new hook')}
                </button>
              ) : null}
            </section>
          ))
        )}
        {how}
        <div>
          <button
            type="button"
            onClick={() => setResult(null)}
            className={`${pillOutlineClassName} inline-flex h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {t('next_another', 'Check another channel')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (channel && !working) {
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
            disabled={!channel || working}
            className={`${pillPrimaryClassName} inline-flex ms-auto h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {working
              ? t('next_working', 'Reading your posts')
              : t('next_run', 'Show me what to post')}
          </button>
        </div>
        {how}
      </div>
    </form>
  );
};
