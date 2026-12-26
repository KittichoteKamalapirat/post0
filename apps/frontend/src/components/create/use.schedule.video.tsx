'use client';

import { useCallback } from 'react';
import { useOpenComposer } from '@post0/frontend/components/launches/helpers/use.open.composer';
import { COVER_SECONDS } from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';
import type { VideoProject } from '@post0/frontend/components/create/create.types';

// Opens the composer with the video or the slides and the caption
export const useScheduleVideo = () => {
  const compose = useOpenComposer();

  return useCallback(
    (project: VideoProject) =>
      compose([
        {
          content: project.caption,
          image: project.slides.length
            ? project.slides.map(({ id, path }) => ({ id, path }))
            : [
                {
                  id: project.mediaId!,
                  path: project.path!,
                  thumbnail: project.thumbnail!,
                  thumbnailTimestamp: COVER_SECONDS * 1000,
                },
              ],
        },
      ]),
    [compose]
  );
};
