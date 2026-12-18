'use client';

import { FC, FormEvent } from 'react';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { pillPrimaryClassName } from '@post0/frontend/components/design/primitives';

export type PasteMessage = {
  tone: 'info' | 'error';
  text: string;
  // set when the message offers to take back what was just done
  undo?: () => void;
};

// The field a link goes into, and the one line beside it that says how the
// last save, removal or refusal went.
export const PasteLink: FC<{
  value: string;
  saving: boolean;
  message: PasteMessage | null;
  onChange: (value: string) => void;
  onSubmit: () => void;
}> = ({ value, saving, message, onChange, onSubmit }) => {
  const t = useT();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (value.trim() && !saving) {
      onSubmit();
    }
  };

  return (
    <div className="flex flex-col gap-[8px] max-w-[720px]">
      <form onSubmit={submit} className="flex gap-[10px]" noValidate>
        <label className="flex-1 min-w-0">
          <span className="sr-only">
            {t('inspiration_link_label', 'Link to a video')}
          </span>
          <input
            type="text"
            inputMode="url"
            autoComplete="off"
            value={value}
            aria-invalid={message?.tone === 'error' || undefined}
            onChange={(event) => onChange(event.target.value)}
            placeholder={t('inspiration_paste_placeholder', 'Paste a video link')}
            className="w-full h-[44px] px-[18px] rounded-full bg-white border border-post0-line text-[14px] text-post0-ink placeholder:text-post0-placeholder outline-none focus:border-post0-ink"
          />
        </label>
        <button
          type="submit"
          disabled={saving || !value.trim()}
          className={clsx(
            pillPrimaryClassName,
            'inline-flex h-[44px] px-[24px] text-[14px]'
          )}
        >
          {t('save', 'Save')}
        </button>
      </form>
      <p
        role="status"
        className={clsx(
          'min-h-[20px] px-[6px] text-[13px] leading-[20px] empty:hidden',
          message?.tone === 'error' ? 'text-post0-accent' : 'text-post0-muted'
        )}
      >
        {message && (
          <>
            {message.text}
            {message.undo && (
              <button
                type="button"
                onClick={message.undo}
                className="ms-[8px] font-[700] text-post0-ink underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-post0-ink rounded-[4px]"
              >
                {t('inspiration_undo', 'Undo')}
              </button>
            )}
          </>
        )}
      </p>
    </div>
  );
};
