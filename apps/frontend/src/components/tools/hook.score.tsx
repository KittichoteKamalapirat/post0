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
import { useHookTest } from '@post0/frontend/components/tools/use.tools';
import { drawHookCard } from '@post0/frontend/components/tools/hook.card';
import { HOOK_LENGTH } from '@post0/nestjs-libraries/dtos/tools/hook.test.dto';
import type {
  HookResult,
  Tries,
  HookVersion,
} from '@post0/frontend/components/tools/tools.types';

const VersionRow: FC<{ version: HookVersion; onCopy: () => void }> = ({
  version,
  onCopy,
}) => {
  const t = useT();
  return (
    <li className="flex items-center gap-[14px] py-[14px]">
      <span
        className={clsx(
          'shrink-0 w-[44px] text-[26px] leading-none font-[700] tracking-[-0.03em] tabular-nums',
          scoreBand(version.score).className
        )}
        role="img"
        aria-label={t('hook_score_label', '{{score}} out of 100', {
          score: version.score,
        })}
      >
        {version.score}
      </span>
      <span className="flex-1 min-w-0 text-[16px] leading-[1.35] font-[600] [overflow-wrap:anywhere]">
        {version.line}
      </span>
      <button
        type="button"
        onClick={onCopy}
        className={`${pillOutlineClassName} inline-flex shrink-0 h-[44px] px-[16px] text-[14px]`}
      >
        {t('copy', 'Copy')}
      </button>
    </li>
  );
};

export const HookTest: FC<{
  tries: Tries;
  onTested: (tries: Tries) => void;
  onRefused: () => void;
}> = ({ tries, onTested, onRefused }) => {
  const t = useT();
  const toaster = useToaster();
  const testHook = useHookTest();
  const [line, setLine] = useState('');
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<HookResult | null>(null);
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
    onTested({ left: data.left, limit: data.limit });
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

  const triesText = t(
    'hook_tries_left',
    '{{left}} of {{limit}} free tests left today',
    { left: tries.left, limit: tries.limit }
  );

  if (result) {
    // the versions come with the best first
    const [best, ...others] = result.stronger;
    const better = best?.score > result.score;
    const rows = better ? others : result.stronger;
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
        <div className="flex flex-col gap-[14px]">
          {better && (
            <ResultCard title={t('hook_use', 'Use this line')}>
              <p className="mt-[10px] text-[20px] leading-[1.35] font-[600] [overflow-wrap:anywhere]">
                {best.line}
              </p>
              <button
                type="button"
                onClick={() => void copy(best.line)}
                className={`${pillPrimaryClassName} mt-[18px] flex w-full min-h-[56px] px-[20px] text-[17px]`}
              >
                {t('hook_copy_line', 'Copy this line')}
              </button>
            </ResultCard>
          )}
          {rows.length > 0 && (
            <ResultCard
              title={
                better
                  ? t('hook_others', 'Or one of these')
                  : t('hook_other_ways', 'Other ways to say it')
              }
            >
              <ul className={resultRowsClassName}>
                {rows.map((version) => (
                  <VersionRow
                    key={version.line}
                    version={version}
                    onCopy={() => void copy(version.line)}
                  />
                ))}
              </ul>
            </ResultCard>
          )}
        </div>
        <Folds>
          <Fold title={t('how_this_works', 'How this works')}>
            <div className={foldTextClassName}>
              <p>
                {t(
                  'hook_estimate',
                  'The score is an AI estimate, not a promise of views. Words in [brackets] are for your real numbers.'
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
            {t('hook_another', 'Test another line')}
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
        {t('hook_title', 'Will your first line stop the scroll?')}
      </h2>
      <p className="mb-[20px] text-center text-[15px] text-post0-muted">
        {t(
          'hook_subtitle',
          'Get a score out of 100 and three stronger versions.'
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
              : t(
                  'hook_no_tries',
                  'You used all your free tests for today. Come back tomorrow.'
                )}
          </span>
          <button
            type="submit"
            disabled={!ready}
            className={`${pillPrimaryClassName} inline-flex ms-auto h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {t('hook_test', 'Test my line')}
          </button>
        </div>
      </div>
    </form>
  );
};
