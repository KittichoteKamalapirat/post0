'use client';

import {
  PostComment,
  withProvider,
} from '@gitroom/frontend/components/new-launch/providers/high.order.provider';
import { ThreadFinisher } from '@gitroom/frontend/components/new-launch/finisher/thread.finisher';
const SettingsComponent = () => {
  return <ThreadFinisher savedAsReply />;
};

export default withProvider({
  postComment: PostComment.POST,
  minimumCharacters: [],
  SettingsComponent: SettingsComponent,
  CustomPreviewComponent: undefined,
  dto: undefined,
  about: {
    text: 'Short text posts, linked to your Instagram.',
    kinds: ['Text', 'Video'],
  },
  describe: () => ({ format: 'Post', caption: 'Your caption is the post.' }),
  maximumCharacters: 500,
  // https://developers.facebook.com/docs/threads/overview
  mediaFit: (media) => {
    const ratio = media.width / media.height;
    return ratio > 10 || ratio < 0.1
      ? {
          status: 'rejected',
          message:
            'Threads only accepts media up to 10:1, so this post will fail.',
        }
      : { status: 'fits', message: 'Shown in full.' };
  },
});
