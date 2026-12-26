'use client';

import { FC } from 'react';
import clsx from 'clsx';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { FORMAT_LOOKS } from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';
import {
  px,
  StepNumber,
  Words,
} from '@post0/frontend/components/create/create.preview';
import { ListSlide } from '@post0/frontend/components/create/create.list';
import {
  CAPTION_LOOK,
  Draft,
  Recording,
} from '@post0/frontend/components/create/create.types';

// The same places and sizes as renderSlides in app.recording.renderer.ts, in
// pixels of its 1080x1350 slide
const EDGE = 90;
const PICTURE_TOP = 590;
// says that there is more to the right
const ARROW = 104;

const buttonClassName =
  'shrink-0 w-[44px] h-[44px] rounded-full bg-post0-ink text-white flex items-center justify-center outline-none transition-opacity hover:opacity-90 disabled:opacity-30 focus-visible:ring-2 focus-visible:ring-post0-ink focus-visible:ring-offset-2';

const WordsSlide: FC<{ draft: Draft; index: number }> = ({ draft, index }) => {
  const picture = draft.pictures?.[index];
  return (
    <>
      <div
        className={clsx(
          'absolute inset-x-0 flex flex-col items-center',
          !picture && 'justify-center'
        )}
        style={{ top: px(EDGE), bottom: px(EDGE), gap: px(26) }}
      >
        {index > 0 && <StepNumber number={index} />}
        <Words
          key={picture ? 'picture' : 'words'}
          text={draft.lines[index]}
          look={CAPTION_LOOK[draft.captionStyle].text}
          kind={
            index > 0
              ? picture
                ? 'numberedPicture'
                : 'numbered'
              : picture
              ? 'titlePicture'
              : 'title'
          }
        />
      </div>
      {picture && (
        <div
          className="absolute inset-x-0 bottom-0 flex justify-center overflow-hidden"
          style={{ top: px(PICTURE_TOP - 8) }}
        >
          <img
            key={picture.path}
            src={picture.path}
            alt=""
            className="self-start box-content border-[#242b2e]"
            style={{
              borderWidth: px(8),
              borderRadius: px(48),
              // as wide as its height allows, a tall one runs off the slide
              width: 'auto',
              minWidth: px(480),
              maxWidth: px(900),
            }}
            onLoad={({ currentTarget: image }) => {
              const ratio = image.naturalWidth / image.naturalHeight;
              const width = Math.min(900, Math.max(480, 690 * ratio));
              image.style.width = px(width);
              image.style.marginTop = px(
                Math.max(0, 690 - width / ratio) * 0.35
              );
            }}
          />
        </div>
      )}
    </>
  );
};

const Slide: FC<{ draft: Draft; index: number }> = ({ draft, index }) => {
  const Content = draft.list ? ListSlide : WordsSlide;
  return (
    <>
      <Content draft={draft} index={index} />
      {index < draft.lines.length - 1 && (
        <div
          className="absolute rounded-full bg-[#242b2e] text-white flex items-center justify-center"
          style={{
            right: px(66),
            bottom: px(66),
            width: px(ARROW),
            height: px(ARROW),
          }}
        >
          <ArrowRight className="w-[58%] h-[58%]" strokeWidth={3} aria-hidden />
        </div>
      )}
    </>
  );
};

export const CreateSlides: FC<{
  draft: Draft;
  // the finished slides, empty while they are only a preview
  made: Recording[];
  scene: number;
  onScene: (scene: number) => void;
}> = ({ draft, made, scene, onScene }) => {
  const t = useT();
  const label = t('create_slide_label', 'Slide {{scene}}: {{text}}', {
    scene: scene + 1,
    text: draft.lines[scene],
  });
  return (
    <div className="flex flex-col gap-[14px]">
      {made[scene] ? (
        <img
          src={made[scene].path}
          alt={label}
          className="w-full aspect-[4/5] rounded-[20px] bg-post0-fill-strong"
        />
      ) : (
        <div
          role="img"
          data-frame
          aria-label={label}
          className="relative w-full aspect-[4/5] overflow-hidden rounded-[20px] [container-type:inline-size]"
          style={{ background: FORMAT_LOOKS[draft.format].background }}
        >
          <Slide key={scene} draft={draft} index={scene} />
        </div>
      )}
      <div className="flex items-center gap-[10px]">
        <button
          type="button"
          disabled={scene === 0}
          onClick={() => onScene(scene - 1)}
          aria-label={t('create_previous_slide', 'Previous slide')}
          className={buttonClassName}
        >
          <ChevronLeft size={20} aria-hidden className="rtl:rotate-180" />
        </button>
        <span className="flex-1 text-center text-[13px] text-post0-muted tabular-nums">
          {scene + 1} / {draft.lines.length}
        </span>
        <button
          type="button"
          disabled={scene === draft.lines.length - 1}
          onClick={() => onScene(scene + 1)}
          aria-label={t('create_next_slide', 'Next slide')}
          className={buttonClassName}
        >
          <ChevronRight size={20} aria-hidden className="rtl:rotate-180" />
        </button>
      </div>
    </div>
  );
};
