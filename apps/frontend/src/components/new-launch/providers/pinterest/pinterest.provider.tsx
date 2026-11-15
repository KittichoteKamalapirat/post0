'use client';

import { FC } from 'react';
import {
  PostComment,
  withProvider,
} from '@gitroom/frontend/components/new-launch/providers/high.order.provider';
import { useSettings } from '@gitroom/frontend/components/launches/helpers/use.values';
import { PinterestBoard } from '@gitroom/frontend/components/new-launch/providers/pinterest/pinterest.board';
import { PinterestSettingsDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/pinterest.dto';
import { Input } from '@gitroom/react/form/input';
import { PinterestPreview } from '@gitroom/frontend/components/new-launch/providers/pinterest/pinterest.preview';
const PinterestSettings: FC = () => {
  const { register, control } = useSettings();
  return (
    <div className="flex flex-col">
      <Input label={'Title'} {...register('title')} />
      <Input label={'Link'} {...register('link')} />
      <PinterestBoard {...register('board')} />
    </div>
  );
};
export default withProvider({
  postComment: PostComment.COMMENT,
  minimumCharacters: [],
  comments: false,
  SettingsComponent: PinterestSettings,
  CustomPreviewComponent: PinterestPreview,
  dto: PinterestSettingsDto,
  about: {
    text: 'Video and image Pins on your boards.',
    kinds: ['Video', 'Images'],
  },
  describe: ({ media }) => ({
    format: media.some((item) => item.video) ? 'Video Pin' : 'Pin',
    caption: 'Your caption is the Pin description. The title is optional.',
  }),
  maximumCharacters: 500,
  mediaFit: (media) => {
    const ratio = media.width / media.height;
    if (ratio < 1 / 2.1) {
      return {
        status: 'cropped',
        frame: 1 / 2.1,
        message:
          'Taller than 1:2.1, so Pinterest crops it in the feed. 2:3 works best.',
      };
    }
    if (media.video && ratio > 1) {
      return {
        status: 'cropped',
        frame: 1,
        message:
          'Horizontal videos get cropped on Pinterest. Use 2:3, 4:5 or 9:16.',
      };
    }
    return { status: 'fits', message: 'Shown in full.' };
  },
});
