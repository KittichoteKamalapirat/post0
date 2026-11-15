'use client';

import {
  PostComment,
  withProvider,
} from '@gitroom/frontend/components/new-launch/providers/high.order.provider';
import { FC } from 'react';
import { Select } from '@gitroom/react/form/select';
import { Checkbox } from '@gitroom/react/form/checkbox';
import { useSettings } from '@gitroom/frontend/components/launches/helpers/use.values';
import { InstagramDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/instagram.dto';
import { InstagramCollaboratorsTags } from '@gitroom/frontend/components/new-launch/providers/instagram/instagram.tags';
import { InstagramAudioSelector } from '@gitroom/frontend/components/new-launch/providers/instagram/instagram.audio';
import { useIntegration } from '@gitroom/frontend/components/launches/helpers/use.integration';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { InstagramPreview } from '@gitroom/frontend/components/new-launch/providers/instagram/instagram.preview';
const postType = [
  {
    value: 'post',
    label: 'Post / Reel',
  },
  {
    value: 'story',
    label: 'Story',
  },
];

const graduationStrategies = [
  {
    value: 'MANUAL',
    label: 'Manual',
  },
  {
    value: 'SS_PERFORMANCE',
    label: 'Auto (based on performance)',
  },
];
const InstagramCollaborators: FC<{
  values?: any;
}> = (props) => {
  const t = useT();
  const { watch, register, formState, control } = useSettings();
  const { integration } = useIntegration();
  const postCurrentType = watch('post_type');
  const isTrialReel = watch('is_trial_reel');
  // The Audio API is only available with Facebook Login, not Instagram Login
  const supportsAudio = integration?.identifier === 'instagram';
  return (
    <>
      <Select
        label="Post Type"
        {...register('post_type', {
          value: 'post',
        })}
      >
        <option value="">{t('select_post_type', 'Select Post Type...')}</option>
        {postType.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </Select>

      {postCurrentType !== 'story' && (
        <InstagramCollaboratorsTags
          label="Collaborators (max 3) - accounts can't be private"
          {...register('collaborators', {
            value: [],
          })}
        />
      )}

      {postCurrentType === 'post' && (
        <div className="mt-[18px]">
          <InstagramAudioSelector
            label={t(
              'instagram_audio_label',
              'Audio (Reels only - single video)'
            )}
            disabled={!supportsAudio}
            {...register('audio')}
          />
        </div>
      )}

      {postCurrentType === 'post' && (
        <div className="mt-[18px] flex flex-col gap-[18px]">
          <Checkbox
            {...register('is_trial_reel', {
              value: false,
            })}
            label={t('trial_reel', 'Trial Reel (share only to non-followers first)')}
          />

          {isTrialReel && (
            <Select
              label="Graduation Strategy"
              {...register('graduation_strategy', {
                value: 'MANUAL',
              })}
            >
              {graduationStrategies.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          )}
        </div>
      )}
    </>
  );
};
export default withProvider<InstagramDto>({
  postComment: PostComment.COMMENT,
  minimumCharacters: [],
  SettingsComponent: InstagramCollaborators,
  CustomPreviewComponent: InstagramPreview,
  dto: InstagramDto,
  about: {
    text: 'Reels, posts and Stories on a Business or Creator account.',
    kinds: ['Video', 'Images'],
  },
  describe: ({ settings, media }) => {
    const story = settings.post_type === 'story';
    const video = media.length === 1 && media[0].video;
    const feedFormat =
      media.length > 1 ? 'Carousel' : video ? 'Reel' : 'Post';
    return {
      format: story ? 'Story' : feedFormat,
      caption: story
        ? "Stories don't show a caption."
        : 'Your caption is the caption.',
      captionHidden: story,
      formats: [
        { label: feedFormat, settings: { post_type: 'post' }, active: !story },
        { label: 'Story', settings: { post_type: 'story' }, active: story },
      ],
    };
  },
  maximumCharacters: 2200,
  comments: 'no-media',
  // https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
  mediaFit: (media, total, settings) => {
    const ratio = media.width / media.height;
    if (media.video || settings?.post_type === 'story') {
      return Math.abs(ratio - 9 / 16) < 0.02
        ? { status: 'fits', message: 'Fills the screen.' }
        : {
            status: 'bars',
            frame: 9 / 16,
            message:
              'Not 9:16, so Instagram shows it with blank space around it.',
          };
    }
    if (ratio < 0.8 || ratio > 1.91) {
      return {
        status: 'rejected',
        message:
          'Instagram only accepts feed images from 4:5 (tall) to 1.91:1 (wide), so this post will fail. Crop it first.',
      };
    }
    return { status: 'fits', message: 'Shown in full in the feed.' };
  },
});
