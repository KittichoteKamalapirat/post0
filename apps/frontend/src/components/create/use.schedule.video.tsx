'use client';

import { useCallback } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { fromUtc } from '@post0/frontend/components/layout/set.timezone';
import { useIntegrationList } from '@post0/frontend/components/launches/helpers/use.integration.list';
import { AddEditModal } from '@post0/frontend/components/new-launch/add.edit.modal';
import { COVER_SECONDS } from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';
import type { VideoProject } from '@post0/frontend/components/create/create.types';

// Opens the composer on the next free slot with the video or the slides and the caption
export const useScheduleVideo = () => {
  const fetch = useFetch();
  const modals = useModals();
  const { data: integrations } = useIntegrationList();

  const schedule: (project: VideoProject) => Promise<void> = useCallback(
    async (project) => {
      const { date } = await (await fetch('/posts/find-slot')).json();

      modals.openModal({
        id: 'add-edit-modal',
        closeOnClickOutside: false,
        removeLayout: true,
        closeOnEscape: false,
        withCloseButton: false,
        fullScreen: true,
        classNames: {
          modal: 'w-[100%] max-w-[1400px] text-textColor',
        },
        children: (
          <AddEditModal
            integrations={integrations}
            allIntegrations={integrations}
            onlyValues={[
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
            ]}
            date={fromUtc(date)}
            mutate={() => {}}
            reopenModal={() => schedule(project)}
          />
        ),
        size: '80%',
        title: '',
      });
    },
    [integrations, modals]
  );

  return schedule;
};
