'use client';

import React, { FC } from 'react';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { PostComment } from '@gitroom/frontend/components/new-launch/providers/high.order.provider';
export const AddPostButton: FC<{
  onClick: () => void;
  num: number;
  postComment: PostComment;
}> = (props) => {
  const { onClick } = props;
  const t = useT();

  return (
    <button
      type="button"
      onClick={onClick}
      className="select-none mt-[10px] text-[12.5px] font-[600] text-post0-ink hover:underline underline-offset-2 mobile:mt-0"
    >
      +{' '}
      {t(
        ...(props.postComment === PostComment.ALL
          ? ['add_a_reply', 'Add a reply']
          : props.postComment === PostComment.POST
          ? ['add_a_post', 'Add a post']
          : ['add_a_comment', 'Add a comment'])
      )}
    </button>
  );
};
