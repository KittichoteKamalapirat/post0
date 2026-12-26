'use client';

import React, { FC, useCallback, useRef } from 'react';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useLaunchStore } from '@post0/frontend/components/new-launch/store';
import {
  Chip,
  isVideo,
  MEDIA_ACCEPT,
  uploadingLabel,
  useMediaUpload,
  useOpenMediaLibrary,
} from '@post0/frontend/components/new-launch/composer.steps';
import { DropFiles } from '@post0/frontend/components/layout/drop.files';
import { SectionLabel } from '@post0/frontend/components/design/primitives';
import { useMediaDirectory } from '@post0/react/helpers/use.media.directory';
import { VideoFrame } from '@post0/react/helpers/video.frame';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { CUSTOMER_BRAND_NAME } from '@post0/helpers/configuration/brand.config';
import {
  ArrowUpIcon,
  PencilIcon,
} from '@post0/frontend/components/ui/icons';

type Media = { id: string; path: string };

// the same key as the first page of the media library
const useRecentMedia = () => {
  const fetch = useFetch();
  return useSWR<{ results: Media[] }>('get-media-0-', async () =>
    (await fetch('/media?page=1')).json()
  );
};

// "What are you posting?": a new post starts from its media
export const PostStart: FC<{
  onStart: (agent?: boolean) => void;
}> = ({ onStart }) => {
  const t = useT();
  const mediaDirectory = useMediaDirectory();
  const setGlobalValueMedia = useLaunchStore((s) => s.setGlobalValueMedia);
  const { data } = useRecentMedia();
  const openLibrary = useOpenMediaLibrary();
  const input = useRef<HTMLInputElement>(null);

  const start = useCallback((media: Media[]) => {
    setGlobalValueMedia(0, media);
    onStart();
  }, []);
  const { add, uploading, progress } = useMediaUpload(start);

  return (
    <div className="flex-1 flex justify-center px-[28px] pt-[100px] pb-[60px] mobile:px-[16px] mobile:pt-[40px] overflow-y-auto">
      <div className="w-[720px] max-w-full text-center">
        <h1 className="text-[30px] font-[700] tracking-[-0.025em] mobile:text-[24px]">
          {t('what_are_you_posting', 'What are you posting?')}
        </h1>
        <p className="text-post0-muted mt-[6px]">
          {t(
            'start_with_your_video',
            'Start with your video. {{brand}} picks the right format for each channel.',
            { brand: CUSTOMER_BRAND_NAME }
          )}
        </p>
        <input
          ref={input}
          type="file"
          multiple
          className="hidden"
          accept={MEDIA_ACCEPT}
          onChange={(e) => {
            add(Array.from(e.target.files || []));
            e.target.value = '';
          }}
        />
        <DropFiles disabled={uploading} onDrop={add} className="mt-[26px]">
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="w-full h-[300px] mobile:h-[220px] bg-white border-[2px] border-dashed border-post0-hair-strong rounded-[24px] flex flex-col items-center justify-center gap-[8px] hover:bg-post0-hover transition-colors"
          >
            <span className="w-[56px] h-[56px] rounded-full bg-post0-fill flex items-center justify-center text-post0-muted mb-[8px]">
              {uploading ? (
                <span className="animate-spin h-[20px] w-[20px] border-[3px] border-post0-muted border-t-transparent rounded-full" />
              ) : (
                <ArrowUpIcon size={24} />
              )}
            </span>
            <b className="text-[17px] font-[600]">
              {uploading ? (
                uploadingLabel(t('uploading', 'Uploading…'), progress)
              ) : (
                <>
                  <span className="mobile:hidden">
                    {t('drop_a_video_or_photos', 'Drop a video or photos')}
                  </span>
                  <span className="hidden mobile:inline">
                    {t('choose_a_video_or_photos', 'Choose a video or photos')}
                  </span>
                </>
              )}
            </b>
            <span className="text-[13px] text-post0-muted">
              <span className="mobile:hidden">
                {t(
                  'or_click_to_browse',
                  'or click to browse · MP4, JPG, PNG · up to 1 GB'
                )}
              </span>
              <span className="hidden mobile:inline">
                {t('media_formats', 'MP4, JPG, PNG · up to 1 GB')}
              </span>
            </span>
          </button>
        </DropFiles>
        <div className="flex justify-center gap-[10px] mt-[18px] flex-wrap">
          <Chip onClick={() => onStart()}>
            <PencilIcon size={16} />
            {t('write_a_text_post', 'Write a text post')}
          </Chip>
          <Chip onClick={() => openLibrary(start)}>
            {t('from_media_library', 'From media library')}
          </Chip>
          <Chip agent onClick={() => onStart(true)}>
            {t('draft_one_with_agent', 'Draft one with Agent')}
          </Chip>
        </div>
        {!!data?.results?.length && (
          <div className="mt-[28px] text-start">
            <SectionLabel className="mb-[8px]">
              {t('recent_uploads', 'Recent uploads')}
            </SectionLabel>
            <div className="flex gap-[10px] overflow-x-auto">
              {data.results.slice(0, 6).map((media) => (
                <button
                  type="button"
                  key={media.id}
                  onClick={() => start([media])}
                  className="w-[72px] shrink-0 aspect-[9/16] rounded-[10px] overflow-hidden bg-post0-fill"
                >
                  {isVideo(media.path) ? (
                    <VideoFrame url={mediaDirectory.set(media.path)} />
                  ) : (
                    <img
                      src={mediaDirectory.set(media.path)}
                      className="w-full h-full object-cover"
                      alt=""
                    />
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
