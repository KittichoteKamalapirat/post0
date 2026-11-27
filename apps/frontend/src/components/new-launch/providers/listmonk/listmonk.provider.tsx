'use client';

import {
  PostComment,
  withProvider,
} from '@post0/frontend/components/new-launch/providers/high.order.provider';
import { ListmonkDto } from '@post0/nestjs-libraries/dtos/posts/providers-settings/listmonk.dto';
import { Input } from '@post0/react/form/input';
import { useSettings } from '@post0/frontend/components/launches/helpers/use.values';
import { SelectList } from '@post0/frontend/components/new-launch/providers/listmonk/select.list';
import { SelectTemplates } from '@post0/frontend/components/new-launch/providers/listmonk/select.templates';

const SettingsComponent = () => {
  const form = useSettings();

  return (
    <>
      <Input label="Subject" {...form.register('subject')} />
      <Input label="Preview" {...form.register('preview')} />
      <SelectList {...form.register('list')} />
      <SelectTemplates {...form.register('template')} />
    </>
  );
};

export default withProvider({
  postComment: PostComment.POST,
  minimumCharacters: [],
  SettingsComponent: SettingsComponent,
  CustomPreviewComponent: undefined,
  dto: ListmonkDto,
  maximumCharacters: 300000,
  inlineImages: true,
});
