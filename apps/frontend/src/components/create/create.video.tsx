'use client';

import { FC, useEffect, useState } from 'react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import {
  pillOutlineClassName,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import { useMediaUpload } from '@post0/frontend/components/new-launch/composer.steps';
import { CreateStart } from '@post0/frontend/components/create/create.start';
import { CreateEditor } from '@post0/frontend/components/create/create.editor';
import {
  useMakingVideo,
  useVideoActions,
  useVideoProjects,
} from '@post0/frontend/components/create/use.video.projects';
import { useScheduleVideo } from '@post0/frontend/components/create/use.schedule.video';
import type {
  Draft,
  Recording,
  VideoProject,
} from '@post0/frontend/components/create/create.types';

export const CreateVideo: FC = () => {
  const t = useT();
  const toaster = useToaster();
  const { data, error, mutate } = useVideoProjects();
  // a workspace makes one video at a time
  useMakingVideo(
    data?.projects.find(({ status }) => status === 'making')?.id,
    () => void mutate()
  );
  const { writeScript, makeVideo } = useVideoActions();
  const schedule = useScheduleVideo();

  const [step, setStep] = useState<'start' | 'writing' | 'edit'>('start');
  const [format, setFormat] = useState<Draft['format']>('hook');
  const [idea, setIdea] = useState('');
  const [recording, setRecording] = useState<Recording | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  // each step is a new screen, a phone would stay scrolled down
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  const { add, uploading, progress } = useMediaUpload(
    ([media]: (Omit<Recording, 'name'> & {
      name?: string;
      originalName?: string;
    })[]) => {
      if (!media) {
        return;
      }
      const added = {
        id: media.id,
        path: media.path,
        name:
          media.originalName ||
          media.name ||
          t('create_recording', 'App recording'),
      };
      setRecording(added);
      setDraft((current) => current && { ...current, recording: added });
    }
  );
  const upload = { uploading, progress };

  const fail = (message: string | null | undefined, fallback: string) =>
    toaster.show(message || fallback, 'warning');

  const write = async () => {
    setStep('writing');
    const { data: script, error: reason } = await writeScript(format, idea);
    if (!script) {
      setStep('start');
      fail(
        reason,
        t('create_write_failed', 'Could not write the script. Try again.')
      );
      return;
    }
    setProjectId(null);
    setDraft({
      ...script,
      format,
      idea,
      captionStyle: 'box',
      recording,
    });
    setStep('edit');
  };

  const make = async () => {
    setStarting(true);
    const { data: made, error: reason } = await makeVideo(draft!);
    if (made) {
      setProjectId(made.id);
    } else {
      fail(
        reason,
        t('create_make_failed', 'Could not make the video. Try again.')
      );
    }
    await mutate().catch(() => undefined);
    setStarting(false);
  };

  const open = ({ id, ...project }: VideoProject) => {
    setProjectId(id);
    setFormat(project.format);
    setIdea(project.idea);
    setRecording(project.recording);
    setDraft({
      format: project.format,
      idea: project.idea,
      openings: project.openings,
      lines: project.lines,
      caption: project.caption,
      captionStyle: project.captionStyle,
      recording: project.recording,
    });
    setStep('edit');
  };

  if (!data) {
    return error ? (
      <div
        role="alert"
        className="flex-1 flex items-center justify-center gap-[12px] text-[14px] text-post0-muted"
      >
        {t('create_load_failed', 'Could not load your videos.')}
        <button
          type="button"
          onClick={() => void mutate()}
          className={`${pillOutlineClassName} inline-flex h-[34px] px-[14px] text-[13px]`}
        >
          {t('try_again', 'Try again')}
        </button>
      </div>
    ) : (
      <div className="w-full max-w-[760px] mx-auto pt-[28px]" aria-busy="true">
        <Skeleton className="h-[220px] rounded-[18px]" />
      </div>
    );
  }

  if (step === 'writing') {
    return (
      <div role="status" className="max-w-[420px] mx-auto pt-[120px]">
        <h2 className="mb-[8px] text-[24px] font-[700]">
          {t('create_writing', 'Writing your script')}
        </h2>
        <p className="text-[15px] text-post0-muted">
          {t('create_writing_hint', '3 opening lines and a free preview.')}
        </p>
      </div>
    );
  }

  if (step === 'edit' && draft) {
    return (
      <CreateEditor
        draft={draft}
        onDraft={setDraft}
        project={data.projects.find(({ id }) => id === projectId) || null}
        starting={starting}
        data={data}
        upload={upload}
        onFiles={add}
        onBack={() => setStep('start')}
        onMake={() => void make()}
        onSchedule={(project) => void schedule(project)}
      />
    );
  }

  return (
    <CreateStart
      format={format}
      onFormat={setFormat}
      idea={idea}
      onIdea={setIdea}
      recording={recording}
      upload={upload}
      onFiles={add}
      data={data}
      onWrite={() => void write()}
      onOpen={open}
    />
  );
};
