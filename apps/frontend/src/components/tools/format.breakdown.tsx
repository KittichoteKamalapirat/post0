'use client';

import { FC, useEffect, useRef, useState } from 'react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
import { seen, Working } from '@post0/frontend/components/design/working';
import { useFormatBreakdown } from '@post0/frontend/components/tools/use.tools';
import {
  FORMAT_IDEA_LENGTH,
  VIDEO_WORDS_LENGTH,
  VIDEO_WORDS_MIN_LENGTH,
} from '@post0/nestjs-libraries/dtos/tools/format.breakdown.dto';
import type {
  FormatBreakdown as Breakdown,
  Tries,
} from '@post0/frontend/components/tools/tools.types';

const fieldClassName =
  'p-[16px] rounded-[18px] bg-white border border-post0-line focus-within:ring-2 focus-within:ring-post0-ink';
const labelClassName = 'block mb-[4px] text-[13px] font-[600] text-post0-muted';
const textareaClassName =
  'block w-full resize-none bg-transparent text-[16px] leading-[1.45] outline-none placeholder:text-post0-placeholder';

export const FormatBreakdown: FC<{
  tries: Tries;
  onUsed: (tries: Tries) => void;
  onRefused: () => void;
}> = ({ tries, onUsed, onRefused }) => {
  const t = useT();
  const toaster = useToaster();
  const breakDown = useFormatBreakdown();
  const [words, setWords] = useState('');
  const [idea, setIdea] = useState('');
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<Breakdown | null>(null);
  // the result takes the place of the form, a screen reader is taken to it
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    resultRef.current?.focus();
  }, [result]);

  const ready =
    words.trim().length >= VIDEO_WORDS_MIN_LENGTH &&
    !!idea.trim() &&
    tries.left > 0;

  const run = async () => {
    setWorking(true);
    const { data, error } = await seen(breakDown(words, idea));
    setWorking(false);
    if (!data) {
      toaster.show(
        error ||
          t('format_failed', 'Could not break this video down. Try again.'),
        'warning'
      );
      // another tab or a teammate may have used today's tries
      onRefused();
      return;
    }
    setResult(data);
    onUsed({ left: data.left, limit: data.limit });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        result!.beats.map(({ line }) => line).join('\n')
      );
      toaster.show(t('copied', 'Copied'), 'success');
    } catch {
      toaster.show(
        t('copy_failed', 'Could not copy. Select the text instead.'),
        'warning'
      );
    }
  };

  const triesText = t(
    'format_tries_left',
    '{{left}} of {{limit}} free breakdowns left today',
    { left: tries.left, limit: tries.limit }
  );

  if (result) {
    return (
      <div
        ref={resultRef}
        tabIndex={-1}
        className="max-w-[760px] mx-auto flex flex-col gap-[16px] outline-none"
      >
        <div>
          <p className="text-[13px] font-[600] text-post0-muted">
            {t('format_name_label', 'The format')}
          </p>
          <h2 className="text-[26px] leading-[1.2] font-[700] tracking-[-0.02em] [overflow-wrap:anywhere]">
            {result.name}
          </h2>
          <p className="mt-[6px] text-[15px] leading-[1.45] text-post0-muted">
            {result.why}
          </p>
        </div>
        <h3 className="mt-[8px] text-[14px] font-[700] text-post0-muted">
          {t('format_script', 'Your video, in the same format')}
        </h3>
        <ol className="flex flex-col gap-[10px]">
          {result.beats.map((beat, index) => (
            <li
              key={`${index}-${beat.part}`}
              className="p-[14px] rounded-[16px] bg-white border border-post0-line"
            >
              <p className="text-[13px] leading-[1.4] text-post0-muted">
                <span className="font-[700] text-post0-ink">{beat.part}</span>
                {' · '}
                {beat.does}
              </p>
              <p className="mt-[6px] text-[16px] leading-[1.4] font-[600] [overflow-wrap:anywhere]">
                {beat.line}
              </p>
            </li>
          ))}
        </ol>
        <p className="text-[13px] leading-[1.4] text-post0-muted">
          {t(
            'format_note',
            'Only the format is taken, the words are new. Words in [brackets] are for your real numbers.'
          )}
        </p>
        <div className="flex flex-wrap items-center gap-[8px]">
          <button
            type="button"
            onClick={() => void copy()}
            className={`${pillPrimaryClassName} inline-flex h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {t('format_copy', 'Copy my script')}
          </button>
          <button
            type="button"
            onClick={() => setResult(null)}
            className={`${pillOutlineClassName} inline-flex h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {t('format_another', 'Try another video')}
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

  if (working) {
    return (
      <Working
        steps={[
          t('format_step_read', 'Reading the video'),
          t('format_step_name', 'Finding its format'),
          t('format_step_write', 'Writing yours in the same format'),
        ]}
      />
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) {
          void run();
        }
      }}
    >
      <h2 className="mb-[8px] text-center text-[32px] leading-[1.15] font-[700] tracking-[-0.03em] mobile:text-[26px]">
        {t('format_title', 'Use the format of a video that worked')}
      </h2>
      <p className="mb-[20px] text-center text-[15px] text-post0-muted">
        {t(
          'format_subtitle',
          'See why it worked, and get the same shape for your own idea.'
        )}
      </p>
      <div className="max-w-[760px] mx-auto flex flex-col gap-[12px]">
        <div className={fieldClassName}>
          <label htmlFor="format-words" className={labelClassName}>
            {t('format_words_label', 'What the video says')}
          </label>
          <textarea
            id="format-words"
            rows={5}
            maxLength={VIDEO_WORDS_LENGTH}
            aria-describedby="format-words-hint"
            value={words}
            onChange={(event) => setWords(event.target.value)}
            placeholder={t(
              'format_words_placeholder',
              'Paste the captions or type what is said, from the first line to the last'
            )}
            className={textareaClassName}
          />
          <p
            id="format-words-hint"
            className="mt-[6px] text-[13px] text-post0-muted"
          >
            {t(
              'format_words_hint',
              'At least a sentence. You can copy the captions from the video.'
            )}
          </p>
        </div>
        <div className={fieldClassName}>
          <label htmlFor="format-idea" className={labelClassName}>
            {t('format_idea_label', 'What your video is about')}
          </label>
          <textarea
            id="format-idea"
            rows={2}
            maxLength={FORMAT_IDEA_LENGTH}
            value={idea}
            onChange={(event) => setIdea(event.target.value)}
            placeholder={t(
              'format_idea_placeholder',
              'My app turns a cooking video into a shopping list'
            )}
            className={textareaClassName}
          />
        </div>
        <div className="flex flex-wrap items-center gap-[8px]">
          <span role="status" className="text-[13px] text-post0-muted">
            {tries.left > 0
              ? triesText
              : t(
                  'format_no_tries',
                  'You used all your free breakdowns for today. Come back tomorrow.'
                )}
          </span>
          <button
            type="submit"
            disabled={!ready}
            className={`${pillPrimaryClassName} inline-flex ms-auto h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {t('format_run', 'Get the format')}
          </button>
        </div>
      </div>
    </form>
  );
};
