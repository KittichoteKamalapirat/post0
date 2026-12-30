'use client';

import { FC, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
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
  NumberArrow,
  ResultCard,
  ResultHeadline,
  resultRowsClassName,
  scoreBand,
} from '@post0/frontend/components/design/result';
import {
  CountUp,
  seen,
  Working,
} from '@post0/frontend/components/design/working';
import {
  useHookTest,
  useLinkHook,
} from '@post0/frontend/components/tools/use.tools';
import { useOpenComposer } from '@post0/frontend/components/launches/helpers/use.open.composer';
import { UpgradeButton } from '@post0/frontend/components/seo/seo.weekly';
import { drawHookCard } from '@post0/frontend/components/tools/hook.card';
import { HOOK_LENGTH } from '@post0/nestjs-libraries/dtos/tools/hook.test.dto';
import type {
  HookResult,
  HookTries,
  HookVersion,
} from '@post0/frontend/components/tools/tools.types';

// One of the lines to post: a stronger one, or the writer's own
const LineOption: FC<{
  option: HookVersion;
  note?: string;
  picked: boolean;
  onPick: () => void;
}> = ({ option, note, picked, onPick }) => {
  const t = useT();
  return (
    <label className="flex cursor-pointer items-center gap-[14px] py-[14px]">
      <input
        type="radio"
        name="hook-line-pick"
        checked={picked}
        onChange={onPick}
        className="h-[20px] w-[20px] shrink-0 accent-[var(--post0-ink)]"
      />
      <span className="flex-1 min-w-0 text-[16px] leading-[1.35] font-[600] [overflow-wrap:anywhere]">
        {option.line}
        {note && (
          <span className="mt-[2px] block text-[13px] font-[500] text-post0-muted">
            {note}
          </span>
        )}
      </span>
      <span
        className={clsx(
          'shrink-0 text-[26px] leading-none font-[700] tracking-[-0.03em] tabular-nums',
          scoreBand(option.score).className
        )}
        role="img"
        aria-label={t('hook_score_label', '{{score}} out of 100', {
          score: option.score,
        })}
      >
        {option.score}
      </span>
    </label>
  );
};

export const HookTest: FC<{
  tries: HookTries;
  onTested: (tries: HookTries) => void;
  onRefused: () => void;
  onPosted: (channels: string[]) => void;
}> = ({ tries, onTested, onRefused, onPosted }) => {
  const t = useT();
  const toaster = useToaster();
  const testHook = useHookTest();
  const linkHook = useLinkHook();
  const compose = useOpenComposer();
  const [line, setLine] = useState('');
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<HookResult | null>(null);
  const [picked, setPicked] = useState<string>();
  // the result takes the place of the form, a screen reader is taken to it
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    resultRef.current?.focus();
  }, [result]);

  const ready = !!line.trim() && tries.left > 0;

  const test = async () => {
    setTesting(true);
    const { data, error } = await seen(testHook(line));
    setTesting(false);
    if (!data) {
      toaster.show(
        error || t('hook_failed', 'Could not test this line. Try again.'),
        'warning'
      );
      // another tab or a teammate may have used today's tests
      onRefused();
      return;
    }
    setResult(data);
    // the versions come with the best first
    const [best] = data.stronger;
    setPicked(
      (
        data.stronger.find(({ works }) => works) ||
        (best.score > data.score ? best : data)
      ).id
    );
    onTested({ left: data.left, limit: data.limit, pro: data.pro });
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toaster.show(t('copied', 'Copied'), 'success');
    } catch {
      toaster.show(
        t('copy_failed', 'Could not copy. Select the text instead.'),
        'warning'
      );
    }
  };

  const share = async () => {
    const blob = await drawHookCard(result!, {
      title: t('hook_card_title', 'My hook scored'),
      outOf: t('hook_out_of', 'out of 100'),
    });
    if (!blob) {
      return;
    }
    const file = new File([blob], 'hook-score.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      // closing the share sheet is not a failure
      await navigator.share({ files: [file] }).catch(() => undefined);
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // the posts keep the score of their line, to hold it against the real views
  const post = ({ id, line }: { id: string; line: string }) =>
    compose([{ content: line }], async (saved, type) => {
      const { data } = await linkHook(
        id,
        saved.map(({ postId }) => postId)
      );
      if (!data) {
        toaster.show(
          t(
            'hook_link_failed',
            'Your post is saved, but we could not keep its score with it.'
          ),
          'warning'
        );
        return;
      }
      // a draft has no day to wait for yet
      if (type !== 'draft') {
        onPosted(saved.map(({ integration }) => integration));
      }
    }).catch(() =>
      toaster.show(
        t('hook_compose_failed', 'Could not open the post. Try again.'),
        'warning'
      )
    );

  const triesText = tries.pro
    ? t('hook_tries_left_day', '{{left}} of {{limit}} scores left today', {
        left: tries.left,
        limit: tries.limit,
      })
    : t(
        'hook_tries_left_month',
        '{{left}} of {{limit}} free scores left this month',
        { left: tries.left, limit: tries.limit }
      );

  if (result) {
    const [best] = result.stronger;
    const better = best.score > result.score;
    const options = [...result.stronger, { ...result, works: false }];
    const choice = options.find(({ id }) => id === picked) || options[0];
    return (
      <div
        ref={resultRef}
        tabIndex={-1}
        className="max-w-[760px] mx-auto flex flex-col gap-[28px] outline-none"
      >
        <div className="flex flex-col gap-[10px] text-center">
          <p className="text-[15px] text-post0-muted [overflow-wrap:anywhere]">
            {result.line}
          </p>
          <ResultHeadline>{result.reason}</ResultHeadline>
        </div>
        <BigNumbers>
          <BigNumber
            value={<CountUp to={result.score} />}
            label={t('hook_your_line', 'Your line')}
            className={scoreBand(result.score).className}
          />
          {better && (
            <>
              <NumberArrow />
              <BigNumber
                value={<CountUp to={best.score} />}
                label={t('hook_best_line', 'Best new line')}
                className={scoreBand(best.score).className}
              />
            </>
          )}
        </BigNumbers>
        <ResultCard title={t('hook_pick', 'Pick your first line')}>
          <fieldset className={resultRowsClassName}>
            <legend className="sr-only">
              {t('hook_pick', 'Pick your first line')}
            </legend>
            {options.map((option) => (
              <LineOption
                key={option.id}
                option={option}
                note={
                  option.id === result.id
                    ? t('hook_your_line', 'Your line')
                    : option.works
                    ? t('hook_works', 'This kind works for you')
                    : undefined
                }
                picked={option.id === choice.id}
                onPick={() => setPicked(option.id)}
              />
            ))}
          </fieldset>
          <button
            type="button"
            onClick={() => void post(choice)}
            className={`${pillPrimaryClassName} mt-[18px] flex w-full min-h-[56px] px-[20px] text-[17px]`}
          >
            {t('hook_post_line', 'Post with this line')}
          </button>
          {choice.line.includes('[') && (
            <p className="mt-[10px] text-center text-[13px] text-post0-muted">
              {t(
                'hook_brackets',
                'Change the words in [brackets] to your real numbers before you post.'
              )}
            </p>
          )}
        </ResultCard>
        <Folds>
          <Fold title={t('how_this_works', 'How this works')}>
            <div className={foldTextClassName}>
              <p>
                {t(
                  'hook_estimate',
                  'The score looks at your first line only, not at the video. It is an AI estimate, not a promise of views. 7 days after you post, Post0 puts the real views next to it.'
                )}
              </p>
            </div>
          </Fold>
        </Folds>
        <div className="flex flex-wrap justify-center gap-[8px]">
          <button
            type="button"
            onClick={() => setResult(null)}
            className={`${pillOutlineClassName} inline-flex h-[44px] px-[20px] text-[14px]`}
          >
            {t('hook_score_another', 'Score another line')}
          </button>
          <button
            type="button"
            onClick={() => void copy(choice.line)}
            className={`${pillOutlineClassName} inline-flex h-[44px] px-[20px] text-[14px]`}
          >
            {t('hook_copy_line', 'Copy this line')}
          </button>
          <button
            type="button"
            onClick={() => void share()}
            className={`${pillOutlineClassName} inline-flex h-[44px] px-[20px] text-[14px]`}
          >
            {t('hook_share', 'Share my score')}
          </button>
        </div>
        <p role="status" className="text-center text-[13px] text-post0-muted">
          {triesText}
        </p>
      </div>
    );
  }

  if (testing) {
    return (
      <Working
        steps={[
          t('hook_step_read', 'Reading your line'),
          t('hook_step_score', 'Scoring it'),
          t('hook_step_write', 'Writing stronger versions'),
        ]}
      />
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) {
          void test();
        }
      }}
    >
      <h2 className="mb-[8px] text-center text-[32px] leading-[1.15] font-[700] tracking-[-0.03em] mobile:text-[26px]">
        {t('hook_video_title', 'Will people stop for your video?')}
      </h2>
      <p className="mb-[20px] text-center text-[15px] text-post0-muted">
        {t(
          'hook_video_subtitle',
          'Get a score before you post. Then see if it was right.'
        )}
      </p>
      <div className="max-w-[760px] mx-auto p-[16px] rounded-[18px] bg-white border border-post0-line shadow-[0_12px_32px_rgba(36,43,46,0.07)] focus-within:ring-2 focus-within:ring-post0-ink">
        <label
          htmlFor="hook-line"
          className="block mb-[4px] text-[13px] font-[600] text-post0-muted"
        >
          {t('hook_label', 'The first line of your video')}
        </label>
        <textarea
          id="hook-line"
          rows={2}
          maxLength={HOOK_LENGTH}
          value={line}
          onChange={(event) => setLine(event.target.value)}
          placeholder={t(
            'hook_placeholder',
            'Here are some tips for cooking faster'
          )}
          className="block w-full resize-none bg-transparent text-[17px] leading-[1.45] outline-none placeholder:text-post0-placeholder"
        />
        <div className="mt-[12px] flex flex-wrap items-center gap-[8px]">
          <span role="status" className="text-[13px] text-post0-muted">
            {tries.left > 0
              ? triesText
              : tries.pro
              ? t(
                  'hook_no_tries_day',
                  'You used all your scores for today. Come back tomorrow.'
                )
              : t(
                  'hook_no_tries_month',
                  'You used all your free scores for this month. Pro gives you 10 a day.'
                )}
          </span>
          <button
            type="submit"
            disabled={!ready}
            className={`${pillPrimaryClassName} inline-flex ms-auto h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {t('hook_score_it', 'Score it')}
          </button>
        </div>
        {!tries.pro && !tries.left && (
          <div className="mt-[12px]">
            <UpgradeButton />
          </div>
        )}
      </div>
    </form>
  );
};
