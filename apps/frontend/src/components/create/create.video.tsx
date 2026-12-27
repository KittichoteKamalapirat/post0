'use client';

import { FC, useEffect, useRef, useState } from 'react';
import { isEqual } from 'lodash';
import { useSearchParams } from 'next/navigation';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import {
  pillOutlineClassName,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import { useMediaUpload } from '@post0/frontend/components/new-launch/composer.steps';
import {
  FORMAT_LOOKS,
  IDEA_LENGTH,
  VIDEO_FORMATS,
} from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';
import { CreateStart } from '@post0/frontend/components/create/create.start';
import { CreateEditor } from '@post0/frontend/components/create/create.editor';
import {
  useMakingVideo,
  useVideoActions,
  useVideoProjects,
} from '@post0/frontend/components/create/use.video.projects';
import { useScheduleVideo } from '@post0/frontend/components/create/use.schedule.video';
import {
  Draft,
  pickTopic,
  Recording,
  sameVideo,
  VideoProject,
} from '@post0/frontend/components/create/create.types';

const named = (
  media: { id: string; path: string; name?: string; originalName?: string },
  fallback: string
): Recording => ({
  id: media.id,
  path: media.path,
  name: media.originalName || media.name || fallback,
});

const withPicture = (
  draft: Draft | null,
  index: number,
  picture: Recording | null
) =>
  draft && {
    ...draft,
    pictures: draft.lines.map((_line, i) =>
      i === index ? picture : draft.pictures?.[i] || null
    ),
  };

export const CreateVideo: FC = () => {
  const t = useT();
  const toaster = useToaster();
  // other pages link here with an idea to start from
  const search = useSearchParams();
  const { data, error, mutate } = useVideoProjects();
  // a workspace makes one video at a time
  useMakingVideo(
    data?.projects.find(({ status }) => status === 'making')?.id,
    () => void mutate()
  );
  const { writeScript, makeVideo, makePicture, makeSheet } = useVideoActions();
  const schedule = useScheduleVideo();

  const [step, setStep] = useState<'start' | 'writing' | 'edit'>('start');
  const [format, setFormat] = useState<Draft['format']>(
    VIDEO_FORMATS.find((name) => name === search.get('format')) || 'hook'
  );
  const [idea, setIdea] = useState(
    (search.get('idea') || '').slice(0, IDEA_LENGTH)
  );
  const [recording, setRecording] = useState<Recording | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [drawing, setDrawing] = useState(false);

  // each step is a new screen, a phone would stay scrolled down
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  const { add, uploading, progress } = useMediaUpload(([media]) => {
    if (!media) {
      return;
    }
    const added = named(media, t('create_recording', 'App recording'));
    setRecording(added);
    // it can arrive after the person went on to slides, which have none
    setDraft(
      (current) =>
        current && {
          ...current,
          recording: FORMAT_LOOKS[current.format].slides ? null : added,
        }
    );
  });
  const upload = { uploading, progress };

  // the slide whose picture is being uploaded, one at a time, and the script
  // it is for: another one can be open by the time the picture arrives
  const pictureOf = useRef<{ index: number; openings?: string[] }>({
    index: 0,
  });
  const pictureUpload = useMediaUpload(([media]) => {
    if (!media) {
      return;
    }
    // the uploader keeps the first callback it was given, so the script that is
    // open now is only known in here
    setDraft((current) =>
      current?.openings === pictureOf.current.openings
        ? withPicture(
            current,
            pictureOf.current.index,
            named(media, t('create_picture', 'Picture'))
          )
        : current
    );
  });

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
    setDraft((current) => ({
      ...script,
      format,
      idea,
      captionStyle: 'box',
      recording: FORMAT_LOOKS[format].slides ? null : recording,
      // the picture of the opening was paid for
      pictures:
        current?.format === format && FORMAT_LOOKS[format].picture
          ? current.pictures
          : undefined,
    }));
    setStep('edit');
  };

  // a link can ask for the script too. Only for slides, a video needs a
  // recording first, and only once: a reload must not write over the script
  const asked = useRef(search.get('write') === '1');
  useEffect(() => {
    if (!asked.current) {
      return;
    }
    asked.current = false;
    window.history.replaceState(null, '', window.location.pathname);
    if (FORMAT_LOOKS[format].slides && idea.trim().length > 2) {
      void write();
    }
  }, []);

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

  const draw = async () => {
    setDrawing(true);
    const { list, pictureIdea } = draft!;
    const { data: picture, error: reason } = await (list
      ? makeSheet(
          [...list.things]
            .sort((a, b) => a.cell - b.cell)
            .map(({ name, shows }) => `${name}: ${shows}`)
        )
      : makePicture(pictureIdea!));
    if (picture) {
      // it was paid for, so a new script for the same format takes it too. The
      // pictures of a list only fit that list
      setDraft((current) =>
        current &&
        (list ? current.list === list : FORMAT_LOOKS[current.format].picture)
          ? withPicture(current, 0, picture)
          : current
      );
    } else {
      fail(
        reason,
        t('create_picture_failed', 'Could not make the picture. Try again.')
      );
    }
    await mutate().catch(() => undefined);
    setDrawing(false);
  };

  const open = ({ id, ...project }: VideoProject) => {
    setProjectId(id);
    setFormat(project.format);
    setIdea(project.idea);
    if (project.recording) {
      setRecording(project.recording);
    }
    setDraft({
      format: project.format,
      idea: project.idea,
      openings: project.openings,
      lines: project.lines,
      caption: project.caption,
      captionStyle: project.captionStyle,
      recording: project.recording,
      voice: project.voice,
      pictures: project.pictures,
      pictureIdea: project.pictureIdea,
      list: project.list,
      // pictures that were made for one of them after this project
      topics: project.topics?.map((topic) =>
        topic.pictures?.[0]
          ? topic
          : data!.projects
              .flatMap(({ topics }) => topics || [])
              .find(
                ({ list, pictures }) =>
                  !!pictures?.[0] && isEqual(list, topic.list)
              ) || topic
      ),
      topic: project.topic,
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
          {FORMAT_LOOKS[format].list
            ? t('create_list_writing_hint', '5 topics and a free preview.')
            : t('create_writing_hint', '3 opening lines and a free preview.')}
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
        pictureUpload={{
          uploading: pictureUpload.uploading,
          progress: pictureUpload.progress,
          index: pictureOf.current.index,
        }}
        onPicture={(index, files) => {
          if (!files) {
            setDraft(withPicture(draft, index, null));
            return;
          }
          pictureOf.current = { index, openings: draft.openings };
          pictureUpload.add(files);
        }}
        drawing={drawing}
        onDraw={() => void draw()}
        onTopic={(topic) => {
          const next = pickTopic(draft, topic);
          setDraft(next);
          // it may have been made before, and must not be paid for again
          setProjectId(
            data.projects.find(
              (project) =>
                project.format === next.format &&
                !!project.path &&
                sameVideo(next, project)
            )?.id || null
          );
        }}
        onVoice={(voice) =>
          setDraft((current) => current && { ...current, voice })
        }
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
