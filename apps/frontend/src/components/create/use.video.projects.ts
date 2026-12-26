'use client';

import { useCallback } from 'react';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import {
  Draft,
  pickTopic,
  Recording,
  Script,
  VideoProject,
  VideoProjects,
} from '@post0/frontend/components/create/create.types';

const idsOf = (pictures: Draft['pictures']) =>
  pictures?.map((picture) => picture?.id || '');

const POLL_MS = 3000;

// The server's reason is only kept when it was written for the person: a
// refusal, and not a crash or a list of invalid fields
export const send = async <T>(request: Promise<Response>) => {
  const response = await request.catch((): null => null);
  const body = await response?.json().catch((): null => null);
  if (response?.ok) {
    return { data: body as T };
  }
  return {
    error:
      response && response.status < 500 && typeof body?.message === 'string'
        ? (body.message as string)
        : null,
  };
};

export const useLoad = () => {
  const fetch = useFetch();
  return useCallback(async (path: string) => {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error(`Loading ${path} failed: ${response.status}`);
    }
    return response.json();
  }, []);
};

export const useVideoProjects = () => {
  const load = useLoad();
  return useSWR<VideoProjects>('/video-projects', load);
};

// Asks after the one video being made until it ends
export const useMakingVideo = (id: string | undefined, onEnd: () => void) => {
  const load = useLoad();
  return useSWR<VideoProject>(id ? `/video-projects/${id}` : null, load, {
    refreshInterval: POLL_MS,
    onSuccess: ({ status }) => {
      if (status !== 'making') {
        onEnd();
      }
    },
  });
};

export const useVideoActions = () => {
  const fetch = useFetch();

  const writeScript = useCallback(
    (format: Draft['format'], idea: string) =>
      send<Script>(
        fetch('/video-projects/script', {
          method: 'POST',
          body: JSON.stringify({ format, idea }),
        })
      ),
    []
  );

  const makeVideo = useCallback(
    (draft: Draft) =>
      send<Pick<VideoProject, 'id'>>(
        fetch('/video-projects', {
          method: 'POST',
          body: JSON.stringify({
            format: draft.format,
            idea: draft.idea,
            openings: draft.openings,
            lines: draft.lines,
            caption: draft.caption,
            captionStyle: draft.captionStyle,
            recordingId: draft.recording?.id,
            voiceId: draft.voice?.id,
            pictures: idsOf(draft.pictures),
            pictureIdea: draft.pictureIdea,
            list: draft.list,
            topic: draft.topic,
            topics:
              draft.topics &&
              pickTopic(draft, draft.topic!).topics!.map((topic) => ({
                ...topic,
                pictures: idsOf(topic.pictures),
              })),
          }),
        })
      ),
    []
  );

  const makePicture = useCallback(
    (idea: string) =>
      send<Recording>(
        fetch('/video-projects/picture', {
          method: 'POST',
          body: JSON.stringify({ idea }),
        })
      ),
    []
  );

  const makeSheet = useCallback(
    (things: string[]) =>
      send<Recording>(
        fetch('/video-projects/sheet', {
          method: 'POST',
          body: JSON.stringify({ things }),
        })
      ),
    []
  );

  const saveVoice = useCallback((sound: Blob) => {
    const body = new FormData();
    body.append('file', sound, 'voice.wav');
    return send<Recording>(
      fetch('/video-projects/voice', { method: 'POST', body })
    );
  }, []);

  return { writeScript, makeVideo, makePicture, makeSheet, saveVoice };
};
