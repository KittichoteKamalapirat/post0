'use client';

import { FC } from 'react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { IDEA_LENGTH } from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';
import { pillOutlineClassName } from '@post0/frontend/components/design/primitives';
import {
  PICTURE_ACCEPT,
  RecordingButton,
} from '@post0/frontend/components/create/create.start';
import type { Draft } from '@post0/frontend/components/create/create.types';

// The picture that fills the opening, made by AI or an own one
export const CreatePicture: FC<{
  draft: Draft;
  onDraft: (draft: Draft) => void;
  cost: number;
  // not enough credits
  short: boolean;
  disabled: boolean;
  drawing: boolean;
  onDraw: () => void;
  upload: { uploading: boolean; progress: number };
  onFiles: (files: File[]) => void;
}> = ({
  draft,
  onDraft,
  cost,
  short,
  disabled,
  drawing,
  onDraw,
  upload,
  onFiles,
}) => {
  const t = useT();
  const idea = draft.pictureIdea || '';
  const picture = draft.pictures?.[0];
  return (
    <>
      <label className="block text-[13px] text-post0-muted">
        {t('create_picture_idea', 'What the picture shows')}
        <textarea
          rows={3}
          maxLength={IDEA_LENGTH}
          disabled={disabled || drawing}
          value={idea}
          onChange={(event) =>
            onDraft({ ...draft, pictureIdea: event.target.value })
          }
          className="mt-[4px] block w-full resize-none px-[12px] py-[10px] rounded-[8px] border border-post0-line bg-white text-[14px] mobile:text-[16px] leading-[1.4] text-post0-ink outline-none focus-visible:border-post0-ink disabled:opacity-60"
        />
      </label>
      <div className="mt-[10px] flex flex-wrap items-center gap-[8px]">
        <button
          type="button"
          disabled={
            disabled ||
            drawing ||
            short ||
            upload.uploading ||
            idea.trim().length < 3
          }
          onClick={onDraw}
          className={`${pillOutlineClassName} inline-flex h-[44px] px-[18px] text-[14px]`}
        >
          {drawing
            ? t('create_picture_making', 'Making your picture')
            : picture
            ? t('create_picture_again', 'Make another, {{cost}} credits', {
                cost,
              })
            : t('create_picture_make', 'Make AI picture, {{cost}} credits', {
                cost,
              })}
        </button>
        <RecordingButton
          recording={picture || null}
          accept={PICTURE_ACCEPT}
          fileLabel={t('create_opening_picture', 'Opening picture')}
          addLabel={t('create_own_picture', 'Use my own')}
          disabled={disabled || drawing}
          onFiles={onFiles}
          {...upload}
        />
      </div>
      <p role="status" className="mt-[8px] text-[13px] text-post0-muted">
        {drawing
          ? t('create_picture_wait', 'This takes up to a minute.')
          : short
          ? t('create_picture_short', 'Not enough credits for an AI picture.')
          : t(
              'create_picture_label',
              'TikTok and Instagram ask you to say so when a picture looks real and was made by AI. Turn that on when you post.'
            )}
      </p>
    </>
  );
};
