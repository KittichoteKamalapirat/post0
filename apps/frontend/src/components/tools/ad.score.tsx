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
import { DropFiles } from '@post0/frontend/components/layout/drop.files';
import { scoreLook } from '@post0/frontend/components/tools/hook.score';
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

  const ready = !!picture && !working && tries.left > 0;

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
    const { data, error } = await scoreAd(picture!.file);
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

  const triesText = t(
    'ad_tries_left',
    '{{left}} of {{limit}} free ad scores left today',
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
          <img
            src={picture?.url}
            alt={t('ad_picture_alt', 'Your ad')}
            className="shrink-0 w-[96px] h-[120px] object-contain rounded-[16px] bg-post0-fill"
          />
          <div className="shrink-0 flex flex-col items-center justify-center w-[96px] h-[96px] rounded-[24px] bg-post0-ink text-white">
            <span className="text-[40px] leading-none font-[800]">
              {result.score}
            </span>
            <span className="text-[12px] text-white/80">
              {t('hook_out_of', 'out of 100')}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-[600] text-post0-muted">
              {t('format_name_label', 'The format')}
            </p>
            <h2 className="text-[20px] leading-[1.2] font-[700]">
              {formatNames[result.format]}
            </h2>
          </div>
        </div>
        <h3 className="mt-[8px] text-[14px] font-[700] text-post0-muted">
          {t('ad_fixes', 'What to fix first')}
        </h3>
        <ol className="flex flex-col gap-[10px]">
          {result.fixes.map((fix, index) => (
            <li
              key={`${index}-${fix}`}
              className="flex gap-[12px] p-[14px] rounded-[16px] bg-white border border-post0-line text-[15px] leading-[1.4]"
            >
              <span className="font-[700]">{index + 1}</span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{fix}</span>
            </li>
          ))}
        </ol>
        <h3 className="mt-[8px] text-[14px] font-[700] text-post0-muted">
          {t('ad_parts', 'Where the points come from')}
        </h3>
        <ul className="flex flex-col gap-[10px]">
          {result.parts.map(({ key, points, note }) => (
            <li
              key={key}
              className="flex items-start gap-[14px] p-[14px] rounded-[16px] bg-white border border-post0-line"
            >
              <span
                role="img"
                aria-label={t('ad_points', '{{points}} of {{most}} points', {
                  points,
                  most: AD_PART_POINTS,
                })}
                className={clsx(
                  'shrink-0 flex items-center justify-center w-[60px] h-[44px] rounded-[12px] text-[15px] font-[800]',
                  scoreLook((points / AD_PART_POINTS) * 100)
                )}
              >
                {points}/{AD_PART_POINTS}
              </span>
              <div className="min-w-0">
                <p className="text-[16px] font-[600]">{partNames[key]}</p>
                <p className="text-[14px] leading-[1.4] text-post0-muted [overflow-wrap:anywhere]">
                  {note}
                </p>
              </div>
            </li>
          ))}
        </ul>
        <p className="text-[13px] leading-[1.4] text-post0-muted">
          {t(
            'ad_estimate',
            'The score is an AI opinion of the picture, not a promise of results. Words in [brackets] are for your real numbers.'
          )}
        </p>
        <div className="flex flex-wrap items-center gap-[8px]">
          <button
            type="button"
            onClick={() => {
              setResult(null);
              setPicture(undefined);
            }}
            className={`${pillPrimaryClassName} inline-flex h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {t('ad_another', 'Score another ad')}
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
          disabled={working}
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
            disabled={working}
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
            {working
              ? t('ad_working', 'Looking at your ad')
              : t('ad_run', 'Score my ad')}
          </button>
        </div>
      </div>
    </form>
  );
};
