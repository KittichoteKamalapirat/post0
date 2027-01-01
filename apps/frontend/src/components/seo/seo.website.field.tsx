'use client';

import 'reflect-metadata';
import { FC, useCallback, useId, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { plainToInstance } from 'class-transformer';
import { Check, Globe } from 'lucide-react';
import { useDebounce } from 'use-debounce';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { CloseGlyph } from '@post0/frontend/components/design/primitives';
import { SeoWebsiteDto } from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { invalidFields } from '@post0/frontend/components/seo/seo.form';
import { useSeoWebsiteIcon } from '@post0/frontend/components/seo/use.seo';

// how long typing pauses before the website is looked up
const PAUSE_MS = 500;

// the host of what is typed, once it reads as a website by the rules of the check
const hostOf = (domain: string) =>
  invalidFields(SeoWebsiteDto, { domain }).size
    ? null
    : plainToInstance(SeoWebsiteDto, { domain }).domain;

// "Your website" on the first visit, showing whether what is typed opens, with
// the site's icon. Only a hint: nothing here stops or changes the check
export const SeoWebsiteField: FC<{
  value: string;
  onChange: (value: string) => void;
}> = ({ value, onChange }) => {
  const t = useT();
  const id = useId();
  const problem = useId();
  const input = useRef<HTMLInputElement>(null);
  const host = hostOf(value);
  const [paused] = useDebounce(host, PAUSE_MS);
  // nothing is asked, or said, about a name still being typed
  const asked = host === paused ? host : null;
  const { data, error } = useSeoWebsiteIcon(asked);
  // the icon the browser could not draw
  const [broken, setBroken] = useState<string | null>(null);
  // the tick takes the clear button's place, which would leave a keyboard on
  // that button nowhere
  const keepFocus = useCallback(
    (button: HTMLButtonElement) => () => {
      if (document.activeElement === button) {
        input.current?.focus();
      }
    },
    []
  );

  const state = !asked
    ? 'idle'
    : data
    ? data.reachable
      ? 'found'
      : 'unreachable'
    : error
    ? 'idle'
    : 'looking';
  const icon = state === 'found' && data?.reachable ? data.icon : null;

  return (
    <div>
      <div className="flex flex-col gap-[6px]">
        <label htmlFor={id} className="text-[14px]">
          {t('seo_first_website', 'Your website')}
        </label>
        <div
          className={clsx(
            'flex h-[52px] items-center gap-[10px] rounded-[12px] border bg-white ps-[14px] pe-[4px] focus-within:ring-2 focus-within:ring-post0-ink',
            state === 'found'
              ? 'border-post0-score-good'
              : state === 'unreachable'
              ? 'border-post0-accent'
              : 'border-post0-line'
          )}
        >
          <span
            aria-hidden="true"
            className="flex h-[22px] w-[22px] shrink-0 items-center justify-center text-post0-muted"
          >
            {icon && icon !== broken ? (
              <img
                src={icon}
                alt=""
                width={22}
                height={22}
                onError={() => setBroken(icon)}
                className="h-[22px] w-[22px] rounded-[6px] object-contain"
              />
            ) : state === 'looking' ? (
              <span className="h-[20px] w-[20px] animate-spin rounded-full border-[2px] border-post0-muted border-t-transparent motion-reduce:animate-none" />
            ) : (
              <Globe size={22} strokeWidth={1.7} />
            )}
          </span>
          <input
            id={id}
            ref={input}
            name="website"
            placeholder="example.com"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-describedby={state === 'unreachable' ? problem : undefined}
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-post0-ink outline-none placeholder:text-post0-placeholder"
          />
          {state === 'found' ? (
            <span
              aria-hidden="true"
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center text-post0-score-good"
            >
              <Check size={20} strokeWidth={2.6} />
            </span>
          ) : (
            !!value && (
              <button
                ref={keepFocus}
                type="button"
                aria-label={t('seo_first_clear', 'Clear website')}
                onClick={() => {
                  onChange('');
                  input.current?.focus();
                }}
                className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
              >
                <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-post0-fill-strong text-post0-muted">
                  <CloseGlyph />
                </span>
              </button>
            )
          )}
        </div>
      </div>
      <div aria-live="polite">
        {state === 'found' && (
          <p className="sr-only">{t('seo_first_found', 'Website found')}</p>
        )}
        {state === 'unreachable' && (
          <p id={problem} className="mt-[6px] text-[13px] text-post0-accent">
            {t(
              'seo_first_unreachable',
              'We could not open this website. Check the spelling, or try again in a minute.'
            )}
          </p>
        )}
      </div>
    </div>
  );
};
