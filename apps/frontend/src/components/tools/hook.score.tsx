'use client';

import { FC, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
import { useHookTest } from '@post0/frontend/components/tools/use.tools';
import { drawHookCard } from '@post0/frontend/components/tools/hook.card';
import { HOOK_LENGTH } from '@post0/nestjs-libraries/dtos/tools/hook.test.dto';
import type {
  HookResult,
  HookTries,
  HookVersion,
} from '@post0/frontend/components/tools/tools.types';

// The number says it too, the colour is only a second sign
const scoreLook = (score: number) =>
  score >= 70
    ? 'bg-[#e6f6ef] text-post0-green-ink'
    : score >= 40
    ? 'bg-[#fbefd2] text-[#6b4a00]'
    : 'bg-[#fbe4e2] text-[#8f1d24]';

const Version: FC<{ version: HookVersion; onCopy: () => void }> = ({
  version,
  onCopy,
}) => {
  const t = useT();
  return (
    <li className="flex items-center gap-[12px] p-[14px] rounded-[16px] bg-white border border-post0-line">
      <span
        className={clsx(
          'shrink-0 flex items-center justify-center w-[44px] h-[44px] rounded-[12px] text-[17px] font-[800]',
          scoreLook(version.score)
        )}
        role="img"
        aria-label={t('hook_score_label', '{{score}} out of 100', {
          score: version.score,
        })}
      >
        {version.score}
      </span>
      <span className="flex-1 min-w-0 text-[15px] leading-[1.35] font-[600] [overflow-wrap:anywhere]">
        {version.line}
      </span>
      <button
        type="button"
        onClick={onCopy}
        className={`${pillOutlineClassName} inline-flex shrink-0 h-[44px] px-[14px] text-[13px]`}
      >
        {t('copy', 'Copy')}
      </button>
    </li>
  );
};

export const HookTest: FC<{
  tries: HookTries;
  onTested: (tries: HookTries) => void;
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

  const ready = !!line.trim() && !testing && tries.left > 0;

  const test = async () => {
    setTesting(true);
    const { data, error } = await testHook(line);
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
    return (
      <div
        ref={resultRef}
        tabIndex={-1}
        className="max-w-[760px] mx-auto flex flex-col gap-[16px] outline-none"
      >
        <div className="flex items-center gap-[16px]">
          <div className="shrink-0 flex flex-col items-center justify-center w-[96px] h-[96px] rounded-[24px] bg-post0-ink text-white">
            <span className="text-[40px] leading-none font-[800]">
              {result.score}
            </span>
            <span className="text-[12px] text-white/80">
              {t('hook_out_of', 'out of 100')}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-[16px] leading-[1.35] font-[700] [overflow-wrap:anywhere]">
              {result.line}
            </p>
            <p className="mt-[4px] text-[14px] leading-[1.4] text-post0-muted">
              {result.reason}
            </p>
          </div>
        </div>
        <h3 className="mt-[8px] text-[14px] font-[700] text-post0-muted">
          {t('hook_stronger', 'Stronger versions')}
        </h3>
        <ul className="flex flex-col gap-[10px]">
          {result.stronger.map((version) => (
            <Version
              key={version.line}
              version={version}
              onCopy={() => void copy(version.line)}
            />
          ))}
        </ul>
        <p className="text-[13px] leading-[1.4] text-post0-muted">
          {t(
            'hook_estimate',
            'The score is an AI estimate, not a promise of views. Words in [brackets] are for your real numbers.'
          )}
        </p>
        <div className="flex flex-wrap items-center gap-[8px]">
          <button
            type="button"
            onClick={() => setResult(null)}
            className={`${pillPrimaryClassName} inline-flex h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {t('hook_another', 'Test another line')}
          </button>
          <button
            type="button"
            onClick={() => void share()}
            className={`${pillOutlineClassName} inline-flex h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {t('hook_share', 'Share my score')}
          </button>
          <span
            role="status"
            className="ms-auto text-[13px] text-post0-muted mobile:ms-0"
          >
            {triesText}
          </span>
        </div>
      </div>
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
            {testing
              ? t('hook_testing', 'Testing your line')
              : t('hook_test', 'Test my line')}
          </button>
        </div>
      </div>
    </form>
  );
};
