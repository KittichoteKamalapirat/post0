'use client';

import { FC, useRef } from 'react';
import clsx from 'clsx';
import { Check, Upload } from 'lucide-react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
import { uploadingLabel } from '@post0/frontend/components/new-launch/composer.steps';
import {
  FORMAT_LOOKS,
  IDEA_LENGTH,
} from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';
import type {
  Draft,
  Recording,
  VideoProject,
  VideoProjects,
} from '@post0/frontend/components/create/create.types';

const outline = 'border-2 border-[#242b2e]/85';

type Format = {
  id: Draft['format'];
  name: string;
  note: string;
  line: string;
  look: string;
  shapes: string[];
};

export const useFormats = (): Format[] => {
  const t = useT();
  return [
    {
      id: 'hook',
      name: t('create_format_hook', 'Hook and app recording'),
      note: t('create_format_hook_note', 'A strong first line, then your app'),
      line: t('create_format_hook_line', 'Stop doing this by hand'),
      look: 'bg-[#e8b04a] text-[#242b2e]',
      shapes: [
        `inset-x-[24%] top-[50%] bottom-[-6%] rounded-[16px] bg-white ${outline}`,
        'inset-x-[32%] top-[60%] h-[14%] rounded-[6px] bg-[#4c7a3f]',
      ],
    },
    {
      id: 'compare',
      name: t('create_format_compare', 'Before and after'),
      note: t(
        'create_format_compare_note',
        'Life without your app, then with it'
      ),
      line: t('create_format_compare_line', 'Before: 40 open tabs'),
      look: 'bg-[#59636b] text-white',
      shapes: [
        'inset-x-0 top-[50%] bottom-0 bg-[#9cc4e4]',
        `inset-x-[24%] top-[60%] bottom-[-6%] rounded-[16px] bg-white ${outline}`,
      ],
    },
    {
      id: 'tips',
      name: t('create_format_tips', 'Three tips'),
      note: t('create_format_tips_note', 'Slides people save for later'),
      line: t('create_format_tips_line', '3 ways to save an hour'),
      look: 'bg-[#e8a196] text-[#4a1418]',
      shapes: [
        `start-[14%] end-[22%] top-[50%] h-[36%] rounded-[10px] bg-white ${outline}`,
        `start-[22%] end-[14%] top-[55%] h-[36%] rounded-[10px] bg-[#fff6f4] ${outline}`,
      ],
    },
    {
      id: 'ranking',
      name: t('create_format_ranking', 'Tier list'),
      note: t('create_format_ranking_note', 'Two slides people argue about'),
      line: t('create_format_ranking_line', 'Dinner ideas, ranked'),
      look: 'bg-[#f3e9d2] text-[#242b2e]',
      shapes: [
        `inset-x-[12%] top-[44%] h-[46%] bg-white ${outline}`,
        'start-[12%] w-[16%] top-[44%] h-[15.5%] bg-[#ff7a66]',
        'start-[12%] w-[16%] top-[59.5%] h-[15%] bg-[#ffce54]',
        'start-[12%] w-[16%] top-[74.5%] h-[15.5%] bg-[#8ec5f4]',
        'start-[34%] end-[18%] top-[51%] h-[2.5%] bg-[#242b2e]/70',
        'start-[34%] end-[18%] top-[66%] h-[2.5%] bg-[#242b2e]/70',
        'start-[34%] end-[18%] top-[81%] h-[2.5%] bg-[#242b2e]/70',
      ],
    },
    {
      id: 'feature',
      name: t('create_format_feature', 'One feature'),
      note: t('create_format_feature_note', 'Show a single thing it does well'),
      line: t('create_format_feature_line', 'One link in, one plan out'),
      look: 'bg-[#93c07c] text-[#1c3a14]',
      shapes: [
        `inset-x-[24%] top-[50%] bottom-[-6%] rounded-[16px] bg-white ${outline}`,
        'inset-x-[32%] top-[60%] h-[14%] rounded-[6px] bg-[#4c7a3f]',
      ],
    },
    {
      id: 'comment',
      name: t('create_format_comment', 'Reply to a comment'),
      note: t('create_format_comment_note', 'Answer a question with your app'),
      line: t('create_format_comment_line', 'Does it work with...?'),
      look: 'bg-[#b7a3de] text-[#2c1a50]',
      shapes: [
        `inset-x-[10%] top-[46%] h-[14%] rounded-[14px] bg-white ${outline}`,
        `inset-x-[24%] top-[66%] bottom-[-6%] rounded-[16px] bg-white ${outline}`,
      ],
    },
    {
      id: 'ai',
      name: t('create_format_ai', 'AI opening'),
      note: t('create_format_ai_note', 'An AI scene first, then your app'),
      line: t('create_format_ai_line', 'What if your fridge had ideas?'),
      look: 'bg-[#242b2e] text-white',
      shapes: [
        `inset-x-[20%] top-[44%] h-[44%] rounded-[10px] bg-[#8fb7d6] ${outline}`,
        'inset-x-[26%] top-[62%] h-[3%] bg-[#242b2e]',
      ],
    },
  ];
};

const gridClassName =
  'grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-[16px] mobile:grid-cols-2 mobile:gap-[12px]';

const Formats: FC<{
  format: Draft['format'];
  onFormat: (format: Draft['format']) => void;
}> = ({ format, onFormat }) => {
  const t = useT();
  return (
    <ul className={gridClassName}>
      {useFormats().map(({ id, name, note, line, look, shapes }) => (
        <li key={name}>
          <button
            type="button"
            aria-pressed={id === format}
            onClick={() => onFormat(id)}
            className="w-full text-start rounded-[14px] outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[8px] focus-visible:outline-post0-ink"
          >
            <span
              className={clsx(
                'block relative overflow-hidden aspect-[3/4] rounded-[14px]',
                look,
                id === format &&
                  'ring-[3px] ring-post0-accent ring-offset-[3px]'
              )}
            >
              <span
                className="absolute inset-x-[9%] top-[12%] text-[17px] leading-[1.15] font-[800]"
                aria-hidden
              >
                {line}
              </span>
              {shapes.map((place) => (
                <span
                  key={place}
                  className={clsx('absolute', place)}
                  aria-hidden
                />
              ))}
            </span>
            <span className="mt-[10px] block text-[14px] font-[600]">
              {name}
            </span>
            <span className="mt-[2px] block text-[13px] leading-[1.4] text-post0-muted">
              {note}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
};

const Recent: FC<{
  projects: VideoProject[];
  onOpen: (project: VideoProject) => void;
}> = ({ projects, onOpen }) => {
  const t = useT();
  const status = {
    making: t('create_status_making', 'Making your video'),
    completed: t('create_status_ready', 'Ready'),
    failed: t('create_status_failed', 'Not finished, credits given back'),
  };
  return (
    <ul className={gridClassName}>
      {projects.map((project) => (
        <li key={project.id}>
          <button
            type="button"
            onClick={() => onOpen(project)}
            className="w-full text-start rounded-[14px] outline-none focus-visible:ring-2 focus-visible:ring-post0-ink focus-visible:ring-offset-2"
          >
            <span className="block aspect-[9/16] rounded-[14px] overflow-hidden bg-post0-fill-strong">
              {project.thumbnail && (
                <img
                  src={project.thumbnail}
                  alt=""
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              )}
            </span>
            <span className="mt-[8px] line-clamp-2 text-[14px] leading-[1.35] font-[600] [overflow-wrap:anywhere]">
              {project.lines[0]}
            </span>
            <span className="mt-[2px] block text-[13px] text-post0-muted">
              {project.status === 'completed' && !project.path
                ? t('create_status_deleted', 'Video deleted')
                : status[project.status]}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
};

// QuickTime is what an iPhone records
export const RECORDING_ACCEPT = 'video/mp4,video/quicktime';

export const PICTURE_ACCEPT = 'image/jpeg,image/png,image/webp';

export const RecordingButton: FC<{
  accept?: string;
  fileLabel?: string;
  addLabel?: string;
  recording: Recording | null;
  uploading: boolean;
  progress: number;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}> = ({
  recording,
  uploading,
  progress,
  disabled,
  onFiles,
  accept = RECORDING_ACCEPT,
  fileLabel,
  addLabel,
}) => {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={accept}
        className="hidden"
        aria-label={
          fileLabel || t('create_recording_file', 'App recording file')
        }
        onChange={(event) => {
          onFiles(Array.from(event.target.files || []).slice(0, 1));
          event.target.value = '';
        }}
      />
      <button
        type="button"
        disabled={uploading || disabled}
        onClick={() => input.current?.click()}
        className={`${pillOutlineClassName} inline-flex min-w-0 max-w-full gap-[8px] h-[44px] px-[18px] text-[14px]`}
      >
        {recording && !uploading ? (
          <Check size={16} aria-hidden className="shrink-0" />
        ) : (
          <Upload size={16} aria-hidden className="shrink-0" />
        )}
        <span className="truncate">
          {uploading
            ? uploadingLabel(t('uploading', 'Uploading'), progress)
            : recording?.name ||
              addLabel ||
              t('create_add_recording', 'Add app recording')}
        </span>
      </button>
    </>
  );
};

export const creditsText = (
  t: ReturnType<typeof useT>,
  { left, limit, monthly }: VideoProjects['credits']
) =>
  monthly
    ? t(
        'create_credits_month',
        '{{left}} of {{limit}} credits left this month',
        { left, limit }
      )
    : t('create_credits_free', '{{left}} of {{limit}} free credits left', {
        left,
        limit,
      });

export const CreateStart: FC<{
  format: Draft['format'];
  onFormat: (format: Draft['format']) => void;
  idea: string;
  onIdea: (idea: string) => void;
  recording: Recording | null;
  upload: { uploading: boolean; progress: number };
  onFiles: (files: File[]) => void;
  data: VideoProjects;
  onWrite: () => void;
  onOpen: (project: VideoProject) => void;
}> = ({
  format,
  onFormat,
  idea,
  onIdea,
  recording,
  upload,
  onFiles,
  data,
  onWrite,
  onOpen,
}) => {
  const t = useT();
  const slides = !!FORMAT_LOOKS[format].slides;
  const ready =
    idea.trim().length > 2 && (slides || (!!recording && !upload.uploading));
  return (
    <div className="w-full max-w-[1010px] mx-auto flex flex-col gap-[36px] pt-[28px] mobile:pt-[8px] mobile:gap-[28px]">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) {
            onWrite();
          }
        }}
      >
        <h2 className="mb-[20px] text-center text-[32px] leading-[1.15] font-[700] tracking-[-0.03em] mobile:text-[26px]">
          {t('create_title', 'What do you want to show?')}
        </h2>
        <div className="max-w-[760px] mx-auto p-[16px] rounded-[18px] bg-white border border-post0-line shadow-[0_12px_32px_rgba(36,43,46,0.07)]">
          <label
            htmlFor="create-idea"
            className="block mb-[4px] text-[13px] font-[600] text-post0-muted"
          >
            {t('create_idea_label', 'Your idea, in one sentence')}
          </label>
          <textarea
            id="create-idea"
            rows={2}
            maxLength={IDEA_LENGTH}
            value={idea}
            onChange={(event) => onIdea(event.target.value)}
            placeholder={
              FORMAT_LOOKS[format].comment
                ? t(
                    'create_idea_comment_placeholder',
                    'Paste a question somebody asked you, and your answer in one sentence'
                  )
                : t(
                    'create_idea_placeholder',
                    'Show how my app turns a cooking video into a recipe'
                  )
            }
            className="block w-full resize-none bg-transparent text-[17px] leading-[1.45] outline-none placeholder:text-post0-placeholder"
          />
          <div className="mt-[12px] flex flex-wrap items-center gap-[8px]">
            {!slides && (
              <RecordingButton
                recording={recording}
                onFiles={onFiles}
                {...upload}
              />
            )}
            <button
              type="submit"
              disabled={!ready}
              className={`${pillPrimaryClassName} inline-flex ms-auto h-[44px] px-[20px] text-[14px] mobile:w-full`}
            >
              {t('create_write_script', 'Write my script, free')}
            </button>
          </div>
          <p role="status" className="mt-[10px] text-[13px] text-post0-muted">
            {FORMAT_LOOKS[format].list
              ? t(
                  'create_list_start_hint',
                  'You get 5 topics to choose from. Each one is 2 slides: a short hook, then a ranking. You only pay when you make them: {{cost}} credits.',
                  { cost: data.cost }
                )
              : slides
              ? t(
                  'create_slides_hint',
                  'You get 4 slides to swipe. You can add a picture to each one in the next step. You only pay when you make them: {{cost}} credits.',
                  { cost: data.cost }
                )
              : recording
              ? t(
                  'create_pay_hint',
                  'You only pay when you make the video: {{cost}} credits.',
                  { cost: data.cost }
                )
              : t(
                  'create_needs_recording',
                  'This format needs a screen recording of your app, MP4 or MOV.'
                )}{' '}
            {creditsText(t, data.credits)}.
          </p>
        </div>
      </form>
      <section>
        <h3 className="mb-[14px] text-[18px] font-[700]">
          {t('create_pick_format', 'Pick a format')}
        </h3>
        <Formats format={format} onFormat={onFormat} />
      </section>
      {data.projects.length > 0 && (
        <section>
          <h3 className="mb-[14px] text-[18px] font-[700]">
            {t('create_your_videos', 'Your videos')}
          </h3>
          <Recent projects={data.projects} onOpen={onOpen} />
        </section>
      )}
    </div>
  );
};
