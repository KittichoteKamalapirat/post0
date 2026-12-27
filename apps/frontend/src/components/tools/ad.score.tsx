'use client';

import { FC, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Upload } from 'lucide-react';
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
import { DropFiles } from '@post0/frontend/components/layout/drop.files';
import { useAdScore } from '@post0/frontend/components/tools/use.tools';
import {
  AD_PART_POINTS,
  AD_PICTURE_SIZE,
  AD_PICTURE_TYPES,
  AdFormat,
  AdPart,
} from '@post0/nestjs-libraries/dtos/tools/ad.score.dto';
import type {
  AdScore,
  Tries,
} from '@post0/frontend/components/tools/tools.types';

const usePartNames = (): Record<AdPart, string> => {
  const t = useT();
  return {
    stop: t('ad_part_stop', 'Stops the scroll'),
    clear: t('ad_part_clear', 'Clear at a glance'),
    offer: t('ad_part_offer', 'Shows what you get'),
    trust: t('ad_part_trust', 'Easy to believe'),
    next: t('ad_part_next', 'Says what to do next'),
  };
};

const useFormatNames = (): Record<AdFormat, string> => {
  const t = useT();
  return {
    socialPost: t('ad_format_social_post', 'Social media post'),
    appMoment: t('ad_format_app_moment', 'Moment inside an app'),
    phoneHeadline: t('ad_format_phone_headline', 'Phone with one headline'),
    beforeAfter: t('ad_format_before_after', 'Before and after'),
    usVsThem: t('ad_format_us_vs_them', 'Us vs them'),
    handwritten: t('ad_format_handwritten', 'Handwritten note'),
    callout: t('ad_format_callout', 'Calls out who it is for'),
    chat: t('ad_format_chat', 'Text message chat'),
    realObject: t('ad_format_real_object', 'Text on a real object'),
    quiz: t('ad_format_quiz', 'Quiz'),
    quote: t('ad_format_quote', 'Customer quote'),
    list: t('ad_format_list', 'List or calendar'),
    billboard: t('ad_format_billboard', 'Billboard'),
    meme: t('ad_format_meme', 'Meme'),
    article: t('ad_format_article', 'Magazine or news article'),
    other: t('ad_format_other', 'Its own format'),
  };
};

export const AdScorer: FC<{
  tries: Tries;
  onScored: (tries: Tries) => void;
  onRefused: () => void;
}> = ({ tries, onScored, onRefused }) => {
  const t = useT();
  const toaster = useToaster();
  const scoreAd = useAdScore();
  const partNames = usePartNames();
  const formatNames = useFormatNames();
  const input = useRef<HTMLInputElement>(null);
  const [picture, setPicture] = useState<{ file: File; url: string }>();
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<AdScore | null>(null);
  // the result takes the place of the form, a screen reader is taken to it
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    resultRef.current?.focus();
  }, [result]);
  useEffect(
    () => () => {
      if (picture) {
        URL.revokeObjectURL(picture.url);
      }
    },
    [picture]
  );

  const ready = !!picture && tries.left > 0;

  const pick = ([file]: File[]) => {
    if (!file) {
      return;
    }
    if (!AD_PICTURE_TYPES.includes(file.type)) {
      toaster.show(
        t('ad_wrong_type', 'Use a JPG, PNG or WebP picture.'),
        'warning'
      );
      return;
    }
    if (file.size > AD_PICTURE_SIZE) {
      toaster.show(
        t('ad_too_big', 'This picture is too big. The most is 10 MB.'),
        'warning'
      );
      return;
    }
    setPicture({ file, url: URL.createObjectURL(file) });
  };

  const run = async () => {
    setWorking(true);
    const { data, error } = await seen(scoreAd(picture!.file));
    setWorking(false);
    if (!data) {
      toaster.show(
        error || t('ad_failed', 'Could not score this ad. Try again.'),
        'warning'
      );
      // another tab or a teammate may have used today's tries
      onRefused();
      return;
    }
    setResult(data);
    onScored({ left: data.left, limit: data.limit });
  };

  const copyFixes = async () => {
    try {
      await navigator.clipboard.writeText(
        result!.fixes.map(({ title, text }) => `${title}\n${text}`).join('\n\n')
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
    'ad_tries_left',
    '{{left}} of {{limit}} free ad scores left today',
    { left: tries.left, limit: tries.limit }
  );

  if (result) {
    // the most a part can still get, once for each part that has a fix
    const missing = (key: AdPart) =>
      AD_PART_POINTS -
      (result.parts.find((part) => part.key === key)?.points ?? 0);
    const fixes = result.fixes.map((fix, index) => ({
      ...fix,
      more:
        result.fixes.findIndex(({ part }) => part === fix.part) === index
          ? missing(fix.part)
          : 0,
    }));
    const after = fixes.reduce((sum, { more }) => sum + more, result.score);
    return (
      <div
        ref={resultRef}
        tabIndex={-1}
        className="max-w-[760px] mx-auto flex flex-col gap-[28px] outline-none"
      >
        <div className="flex flex-col items-center gap-[18px]">
          <img
            src={picture?.url}
            alt={t('ad_picture_alt', 'Your ad')}
            className="max-w-[120px] max-h-[120px] rounded-[12px] border border-post0-line"
          />
          <ResultHeadline>{result.verdict}</ResultHeadline>
        </div>
        <BigNumbers>
          <BigNumber
            value={<CountUp to={result.score} />}
            label={t('ad_now', 'Now')}
            className={scoreBand(result.score).className}
          />
          {after > result.score && (
            <>
              <NumberArrow />
              <BigNumber
                value={<CountUp to={after} />}
                label={t('ad_after', 'Up to, after {{count}} fixes', {
                  count: fixes.length,
                })}
                className={scoreBand(after).className}
              />
            </>
          )}
        </BigNumbers>
        <ResultCard title={t('ad_what_to_fix', 'What to fix')}>
          <ol className={resultRowsClassName}>
            {fixes.map(({ title, text, more }, index) => (
              <li
                key={index}
                className="flex items-start gap-[14px] py-[16px] [overflow-wrap:anywhere]"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-[17px] leading-[1.35] font-[600]">
                    {title}
                  </p>
                  <p className="mt-[4px] text-[15px] leading-[1.5] text-post0-muted">
                    {text}
                  </p>
                </div>
                {more > 0 && (
                  <span className="shrink-0 text-[17px] leading-[1.35] font-[600] tabular-nums text-post0-green-ink">
                    +{more}
                  </span>
                )}
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => void copyFixes()}
            className={`${pillPrimaryClassName} mt-[8px] flex w-full min-h-[56px] px-[20px] text-[17px]`}
          >
            {t('ad_copy_fixes', 'Copy the fixes')}
          </button>
        </ResultCard>
        <Folds>
          <Fold title={t('ad_parts', 'Where the points come from')}>
            <ul className="divide-y divide-post0-hair">
              {result.parts.map(({ key, points, note }) => (
                <li key={key} className="flex items-start gap-[14px] py-[12px]">
                  <span
                    role="img"
                    aria-label={t(
                      'ad_points',
                      '{{points}} of {{most}} points',
                      { points, most: AD_PART_POINTS }
                    )}
                    className={clsx(
                      'shrink-0 w-[56px] text-[17px] leading-[1.4] font-[700] tabular-nums',
                      scoreBand((points / AD_PART_POINTS) * 100).className
                    )}
                  >
                    {points}/{AD_PART_POINTS}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[16px] font-[600]">{partNames[key]}</p>
                    <p className="text-[14px] leading-[1.45] text-post0-muted [overflow-wrap:anywhere]">
                      {note}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Fold>
          <Fold title={t('how_this_works', 'How this works')}>
            <div className={foldTextClassName}>
              <p>
                {t('ad_format_is', 'The format of this ad: {{format}}.', {
                  format: formatNames[result.format],
                })}
              </p>
              <p>
                {t(
                  'ad_up_to',
                  'An ad gets up to {{most}} points for each of five things. The second number is the most your ad can get when the things with a fix get all their points.',
                  { most: AD_PART_POINTS }
                )}
              </p>
              <p>
                {t(
                  'ad_estimate',
                  'The score is an AI opinion of the picture, not a promise of results. Words in [brackets] are for your real numbers.'
                )}
              </p>
            </div>
          </Fold>
        </Folds>
        <div className="flex flex-col items-center gap-[12px]">
          <button
            type="button"
            onClick={() => {
              setResult(null);
              setPicture(undefined);
            }}
            className={`${pillOutlineClassName} inline-flex h-[44px] px-[20px] text-[14px]`}
          >
            {t('ad_another', 'Score another ad')}
          </button>
          <p role="status" className="text-[13px] text-post0-muted">
            {triesText}
          </p>
        </div>
      </div>
    );
  }

  if (working) {
    return (
      <Working
        steps={[
          t('ad_step_open', 'Opening your picture'),
          t('ad_step_score', 'Scoring five things in it'),
          t('ad_step_fix', 'Picking what to fix'),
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
        {t('ad_title', 'Is your ad ready to run?')}
      </h2>
      <p className="mb-[20px] text-center text-[15px] text-post0-muted">
        {t(
          'ad_subtitle',
          'Add a picture ad. Get a score out of 100, its format and what to fix first.'
        )}
      </p>
      <div className="max-w-[760px] mx-auto flex flex-col gap-[12px]">
        <DropFiles
          onDrop={pick}
          className="overflow-hidden flex flex-col items-center justify-center gap-[14px] min-h-[220px] p-[20px] rounded-[18px] bg-white border border-post0-line"
        >
          <input
            ref={input}
            type="file"
            accept={AD_PICTURE_TYPES.join(',')}
            className="hidden"
            aria-label={t('ad_file', 'Ad picture file')}
            onChange={(event) => {
              pick(Array.from(event.target.files || []));
              event.target.value = '';
            }}
          />
          {picture ? (
            <img
              src={picture.url}
              alt={t('ad_picture_alt', 'Your ad')}
              className="max-w-full max-h-[360px] rounded-[12px]"
            />
          ) : null}
          <button
            type="button"
            onClick={() => input.current?.click()}
            className={`${pillOutlineClassName} inline-flex gap-[8px] h-[44px] px-[18px] text-[14px]`}
          >
            <Upload size={16} aria-hidden className="shrink-0" />
            {picture
              ? t('ad_change', 'Change the picture')
              : t('ad_add', 'Add your ad')}
          </button>
          <p className="text-center text-[13px] text-post0-muted">
            {t('ad_types', 'JPG, PNG or WebP, up to 10 MB')}
          </p>
        </DropFiles>
        <p className="text-[13px] leading-[1.4] text-post0-muted">
          {t(
            'ad_privacy',
            'Your picture is sent to OpenAI to be scored. Post0 does not save it.'
          )}
        </p>
        <div className="flex flex-wrap items-center gap-[8px]">
          <span role="status" className="text-[13px] text-post0-muted">
            {tries.left > 0
              ? triesText
              : t(
                  'ad_no_tries',
                  'You used all your free ad scores for today. Come back tomorrow.'
                )}
          </span>
          <button
            type="submit"
            disabled={!ready}
            className={`${pillPrimaryClassName} inline-flex ms-auto h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {t('ad_run', 'Score my ad')}
          </button>
        </div>
      </div>
    </form>
  );
};
