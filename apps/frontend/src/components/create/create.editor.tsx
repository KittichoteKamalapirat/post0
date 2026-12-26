'use client';

import { FC, ReactNode, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Type, X } from 'lucide-react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  FORMAT_LOOKS,
  VIDEO_LINE_LENGTH,
  withoutEmojis,
} from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
import { CreateSlides } from '@post0/frontend/components/create/create.slides';
import {
  CreateListFields,
  CreateSheet,
  CreateTopics,
} from '@post0/frontend/components/create/create.list';
import { CreatePicture } from '@post0/frontend/components/create/create.picture';
import {
  CreateVoice,
  VoiceState,
} from '@post0/frontend/components/create/create.voice';
import { CreatePreview } from '@post0/frontend/components/create/create.preview';
import {
  creditsText,
  PICTURE_ACCEPT,
  RecordingButton,
  useFormats,
} from '@post0/frontend/components/create/create.start';
import {
  CAPTION_LOOK,
  Draft,
  Recording,
  sameVideo,
  VideoProject,
  VideoProjects,
} from '@post0/frontend/components/create/create.types';

type Stage = 'draft' | 'making' | 'ready' | 'changed' | 'failed';

// What the last made video means for the words on the screen now
const stageOf = (
  draft: Draft,
  project: VideoProject | null,
  starting: boolean
): Stage => {
  if (starting || project?.status === 'making') {
    return 'making';
  }
  // no path means the video was deleted from the media library
  if (project?.status === 'completed' && !project.path) {
    return 'draft';
  }
  if (project?.status === 'completed') {
    return sameVideo(draft, project) ? 'ready' : 'changed';
  }
  return project ? 'failed' : 'draft';
};

const Block: FC<{ title: string; children: ReactNode }> = ({
  title,
  children,
}) => (
  <section>
    <h3 className="mb-[10px] text-[16px] font-[600]">{title}</h3>
    {children}
  </section>
);

export const CreateEditor: FC<{
  draft: Draft;
  onDraft: (draft: Draft) => void;
  project: VideoProject | null;
  starting: boolean;
  data: VideoProjects;
  upload: { uploading: boolean; progress: number };
  onFiles: (files: File[]) => void;
  pictureUpload: { uploading: boolean; progress: number; index: number };
  // no files takes the picture away
  onPicture: (index: number, files: File[] | null) => void;
  // the AI is making the picture of the opening
  drawing: boolean;
  onDraw: () => void;
  onTopic: (topic: number) => void;
  onVoice: (voice: Recording | null) => void;
  onBack: () => void;
  onMake: () => void;
  onSchedule: (project: VideoProject) => void;
}> = ({
  draft,
  onDraft,
  project,
  starting,
  data,
  upload,
  onFiles,
  pictureUpload,
  onPicture,
  drawing,
  onDraw,
  onTopic,
  onVoice,
  onBack,
  onMake,
  onSchedule,
}) => {
  const t = useT();
  const [scene, setScene] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const preview = useRef<HTMLDivElement>(null);
  // on a phone the lines to read are far above the button that records
  useEffect(() => {
    if (voiceState === 'recording') {
      preview.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [voiceState]);
  const format = useFormats().find(({ id }) => id === draft.format);
  const slides = !!FORMAT_LOOKS[draft.format].slides;
  const picturing = !!FORMAT_LOOKS[draft.format].picture;
  const stage = stageOf(draft, project, starting);
  const busy = stage === 'making';
  // a change stops the preview, and with it the voice being recorded
  const locked = busy || !['idle', 'missing'].includes(voiceState);
  const { list } = draft;
  const emptyLine = [
    ...draft.lines,
    ...(list ? [...list.rows, ...list.things.map(({ name }) => name)] : []),
  ].some((line) => !line.trim());
  const short = data.credits.left < data.cost;

  const setLine = (index: number, text: string) =>
    onDraft({
      ...draft,
      lines: draft.lines.map((line, i) => (i === index ? text : line)),
    });

  const status = {
    draft: t('create_free_preview', 'Free preview, no credits used yet'),
    making: slides
      ? t(
          'create_slides_making',
          'Making your slides. This takes a few seconds.'
        )
      : t(
          'create_making',
          'Making your video. This takes about a minute, and you can leave this page.'
        ),
    ready: slides
      ? t('create_slides_ready', 'Your slides are ready')
      : t('create_ready', 'Your video is ready'),
    changed: slides
      ? t('create_slides_changed', 'You changed the slides after making them')
      : t('create_changed', 'You changed the script after making the video'),
    failed: project?.error || '',
  }[stage];
  const problem =
    !slides && !draft.recording
      ? t('create_recording_gone', 'Add a recording of your app first')
      : picturing && !draft.pictures?.[0]
      ? t('create_picture_missing', 'Add a picture for the opening first')
      : voiceState === 'missing'
      ? t('create_voice_missing', 'Record your voice first')
      : emptyLine
      ? list
        ? t('create_list_empty', 'Only the last line can be empty')
        : t('create_empty_line', 'Every scene needs a line')
      : short
      ? t('create_no_credits', 'Not enough credits for this video')
      : '';

  const scenes = slides
    ? [
        t('create_slide_title', 'Title'),
        ...[1, 2, 3].map((number) =>
          t('create_slide_tip', 'Tip {{number}}', { number })
        ),
      ]
    : [
        t('create_scene_opening', 'Opening line'),
        t('create_scene_start', 'App: the start of your recording'),
        t('create_scene_end', 'App: the end of your recording'),
        t('create_scene_ending', 'Ending'),
      ];

  return (
    <div className="w-full max-w-[1120px] mx-auto">
      <div className="flex flex-wrap items-center gap-[10px] pb-[16px] border-b border-post0-hair">
        <button
          type="button"
          onClick={onBack}
          // the pictures being drawn only fit this list
          disabled={drawing && !!list}
          className={`${pillOutlineClassName} inline-flex h-[40px] px-[16px] text-[14px]`}
        >
          {t('create_back', 'Back')}
        </button>
        <h2 className="flex-1 min-w-[180px] text-[18px] font-[600]">
          {format?.name}
        </h2>
        <div className="text-end mobile:text-start mobile:w-full">
          <p role="status" className="text-[13px] leading-[1.4]">
            {(stage !== 'making' && stage !== 'ready' && problem) || status}
          </p>
          <p className="text-[13px] leading-[1.4] text-post0-muted">
            {creditsText(t, data.credits)}
          </p>
        </div>
        {stage === 'ready' ? (
          <button
            type="button"
            onClick={() => onSchedule(project!)}
            className={`${pillPrimaryClassName} inline-flex h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {t('schedule', 'Schedule')}
          </button>
        ) : (
          <button
            type="button"
            onClick={onMake}
            disabled={
              locked ||
              !!problem ||
              drawing ||
              upload.uploading ||
              pictureUpload.uploading
            }
            className={`${pillPrimaryClassName} inline-flex h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {busy
              ? slides
                ? t('create_slides_making_short', 'Making slides')
                : t('create_making_short', 'Making video')
              : stage === 'changed'
              ? t('create_make_again', 'Make again, {{cost}} credits', {
                  cost: data.cost,
                })
              : slides
              ? t('create_make_slides', 'Make slides, {{cost}} credits', {
                  cost: data.cost,
                })
              : t('create_make', 'Make video, {{cost}} credits', {
                  cost: data.cost,
                })}
          </button>
        )}
      </div>
      <div className="flex items-start gap-[28px] pt-[24px] mobile:flex-col mobile:items-stretch mobile:gap-[24px]">
        <div className="flex-[1_1_360px] min-w-0 flex flex-col gap-[26px]">
          {draft.openings.length > 0 && (
            <section>
              <h3 className="text-[16px] font-[600]">
                {t('create_scene_opening', 'Opening line')}
              </h3>
              <p className="mt-[2px] mb-[12px] text-[14px] text-post0-muted">
                {t(
                  'create_opening_hint',
                  'Pick one, then change any words. This is free.'
                )}
              </p>
              <div className="flex flex-col gap-[8px]">
                {draft.openings.map((opening) => (
                  <button
                    key={opening}
                    type="button"
                    disabled={locked}
                    aria-pressed={draft.lines[0] === opening}
                    onClick={() => {
                      setLine(0, opening);
                      setScene(0);
                    }}
                    className={clsx(
                      'min-h-[44px] px-[14px] py-[10px] rounded-[10px] border-2 bg-white text-start text-[14px] font-[600] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-post0-ink disabled:opacity-60',
                      draft.lines[0] === opening
                        ? 'border-post0-accent'
                        : 'border-post0-line hover:bg-post0-hover'
                    )}
                  >
                    {opening}
                  </button>
                ))}
              </div>
            </section>
          )}
          {list && (
            <>
              <CreateTopics
                draft={draft}
                disabled={locked || drawing || emptyLine}
                onTopic={(topic) => {
                  setScene(0);
                  onTopic(topic);
                }}
              />
              <Block title={t('create_sheet', 'Pictures')}>
                <CreateSheet
                  picture={draft.pictures?.[0]}
                  cost={data.pictureCost}
                  short={data.credits.left < data.pictureCost}
                  disabled={locked || drawing || emptyLine}
                  drawing={drawing}
                  onDraw={() => {
                    setScene(1);
                    onDraw();
                  }}
                />
              </Block>
              <Block title={t('create_script', 'Script')}>
                <CreateListFields
                  draft={draft}
                  onDraft={onDraft}
                  disabled={locked || drawing}
                  onScene={setScene}
                />
              </Block>
            </>
          )}
          {picturing && (
            <Block title={t('create_opening_picture', 'Opening picture')}>
              <CreatePicture
                draft={draft}
                onDraft={onDraft}
                cost={data.pictureCost}
                short={data.credits.left < data.pictureCost}
                disabled={locked}
                drawing={drawing}
                onDraw={() => {
                  setScene(0);
                  onDraw();
                }}
                upload={pictureUpload}
                onFiles={(files) => {
                  setScene(0);
                  onPicture(0, files);
                }}
              />
            </Block>
          )}
          {!list && (
            <Block title={t('create_script', 'Script')}>
              <div className="flex flex-col">
                {scenes.map((name, index) => (
                  <div
                    key={name}
                    className={clsx(
                      'flex gap-[12px] p-[12px] mx-[-12px] mobile:mx-0 rounded-[12px] transition-colors',
                      scene === index && 'bg-post0-tint'
                    )}
                  >
                    <span
                      aria-hidden
                      className="shrink-0 w-[36px] h-[36px] rounded-[10px] bg-white border border-post0-line flex items-center justify-center text-[14px] font-[700]"
                    >
                      {!slides ? index + 1 : index || <Type size={16} />}
                    </span>
                    <div className="flex-1 min-w-0">
                      <label className="block text-[13px] text-post0-muted">
                        {name}
                        <textarea
                          rows={2}
                          maxLength={VIDEO_LINE_LENGTH}
                          disabled={locked}
                          value={draft.lines[index]}
                          onFocus={() => {
                            setPlaying(false);
                            setScene(index);
                          }}
                          onChange={(event) =>
                            setLine(index, withoutEmojis(event.target.value))
                          }
                          className="mt-[4px] block w-full resize-none px-[12px] py-[10px] rounded-[8px] border border-post0-line bg-white text-[14px] mobile:text-[16px] leading-[1.4] text-post0-ink outline-none focus-visible:border-post0-ink disabled:opacity-60"
                        />
                      </label>
                      {slides && (
                        <div className="mt-[8px] flex items-center gap-[8px]">
                          <RecordingButton
                            recording={draft.pictures?.[index] || null}
                            accept={PICTURE_ACCEPT}
                            fileLabel={t(
                              'create_picture_file',
                              'Picture for slide {{number}}',
                              { number: index + 1 }
                            )}
                            addLabel={t('create_add_picture', 'Add picture')}
                            disabled={locked || pictureUpload.uploading}
                            uploading={
                              pictureUpload.uploading &&
                              pictureUpload.index === index
                            }
                            progress={pictureUpload.progress}
                            onFiles={(files) => {
                              setScene(index);
                              onPicture(index, files);
                            }}
                          />
                          {draft.pictures?.[index] && (
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => onPicture(index, null)}
                              aria-label={t(
                                'create_remove_picture',
                                'Remove the picture of slide {{number}}',
                                { number: index + 1 }
                              )}
                              className="shrink-0 w-[44px] h-[44px] rounded-full flex items-center justify-center text-post0-muted outline-none hover:bg-post0-hover focus-visible:ring-2 focus-visible:ring-post0-ink"
                            >
                              <X size={16} aria-hidden />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Block>
          )}
        </div>
        <div
          ref={preview}
          className="sticky top-[20px] mobile:static scroll-mt-[80px] flex-[0_1_310px] min-w-[240px] mobile:flex-none mobile:order-first mobile:w-[230px] mobile:self-center"
        >
          {slides ? (
            <CreateSlides
              draft={draft}
              made={stage === 'ready' ? project!.slides : []}
              scene={scene}
              onScene={setScene}
            />
          ) : stage === 'ready' ? (
            <video
              key={project!.path}
              src={project!.path!}
              poster={project!.thumbnail || undefined}
              controls
              playsInline
              className="w-full aspect-[9/16] rounded-[20px] bg-post0-fill-strong"
              aria-label={t('create_your_video', 'Your video')}
            />
          ) : (
            <CreatePreview
              draft={draft}
              scene={scene}
              onScene={setScene}
              playing={playing}
              onPlaying={setPlaying}
              quiet={voiceState === 'recording'}
            />
          )}
        </div>
        <div className="flex-[1_1_230px] min-w-0 flex flex-col gap-[24px]">
          <Block title={t('create_caption_style', 'Caption style')}>
            <div className="grid grid-cols-3 gap-[8px]">
              {(Object.keys(CAPTION_LOOK) as (keyof typeof CAPTION_LOOK)[]).map(
                (style) => (
                  <button
                    key={style}
                    type="button"
                    disabled={locked}
                    aria-pressed={draft.captionStyle === style}
                    onClick={() => onDraft({ ...draft, captionStyle: style })}
                    className={clsx(
                      'h-[52px] rounded-[10px] bg-[#8fa79a] outline-none focus-visible:ring-2 focus-visible:ring-post0-ink focus-visible:ring-offset-2 disabled:opacity-60',
                      draft.captionStyle === style &&
                        'shadow-[inset_0_0_0_3px_var(--post0-accent)]'
                    )}
                  >
                    <span
                      className={clsx(
                        'px-[6px] py-[2px] rounded-[4px] text-[15px] font-[800]',
                        CAPTION_LOOK[style].text
                      )}
                    >
                      {t(`create_caption_${style}`, CAPTION_LOOK[style].label)}
                    </span>
                  </button>
                )
              )}
            </div>
          </Block>
          {!slides && (
            <>
              <Block title={t('create_voice', 'Voice')}>
                <CreateVoice
                  voice={draft.voice || null}
                  onVoice={onVoice}
                  disabled={
                    busy ||
                    drawing ||
                    upload.uploading ||
                    pictureUpload.uploading
                  }
                  playing={playing}
                  onPlaying={(play) => {
                    setScene(0);
                    setPlaying(play);
                  }}
                  state={voiceState}
                  onState={setVoiceState}
                />
              </Block>
              <Block title={t('create_recording', 'App recording')}>
                <RecordingButton
                  recording={draft.recording}
                  disabled={locked}
                  onFiles={onFiles}
                  {...upload}
                />
              </Block>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
