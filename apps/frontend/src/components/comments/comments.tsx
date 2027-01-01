'use client';

import { FC } from 'react';
import { partition } from 'lodash';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import {
  pillOutlineClassName,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import {
  Fold,
  Folds,
  foldTextClassName,
  ResultHeadline,
} from '@post0/frontend/components/design/result';
import { ConnectChannel } from '@post0/frontend/components/tools/channel.picker';
import { CommentCard } from '@post0/frontend/components/comments/comment.card';
import {
  useComments,
  useReply,
} from '@post0/frontend/components/comments/use.comments';
import type { Conversation } from '@post0/frontend/components/comments/comments.types';

const listClassName = 'flex flex-col gap-[14px]';

export const Comments: FC = () => {
  const t = useT();
  const toaster = useToaster();
  const { data, error, isValidating, mutate } = useComments();
  const sendReply = useReply();

  const reply = async (comment: Conversation, message: string) => {
    const answer = await sendReply(comment.channel, comment.id, message);
    if (!answer.data) {
      return (
        answer.error ||
        t(
          'comments_reply_unknown',
          'We could not confirm your reply. Open the post to see if it is there before you send it again.'
        )
      );
    }
    const sent = answer.data;
    // the platform can take a moment to list it, so it is added here
    void mutate(
      (now) =>
        now && {
          ...now,
          comments: now.comments.map((other) =>
            other.id === comment.id && other.channel === comment.channel
              ? {
                  ...other,
                  replies: [...other.replies, sent],
                  waiting: false,
                  lastAt: sent.createdAt,
                }
              : other
          ),
        },
      { revalidate: false }
    );
    toaster.show(t('comments_sent', 'Reply sent'), 'success');
    return undefined;
  };

  const again = (
    <button
      type="button"
      disabled={isValidating}
      onClick={() => void mutate()}
      className={`${pillOutlineClassName} inline-flex h-[44px] px-[20px] text-[14px]`}
    >
      {isValidating
        ? t('loading', 'Loading')
        : error
        ? t('try_again', 'Try again')
        : t('comments_refresh', 'Check again')}
    </button>
  );

  if (!data) {
    return error ? (
      <div
        role="alert"
        className="flex-1 flex items-center justify-center gap-[12px] text-[14px] text-post0-muted"
      >
        {t('comments_load_failed', 'Could not load your comments.')}
        {again}
      </div>
    ) : (
      <div
        className="w-full max-w-[760px] mx-auto pt-[28px] flex flex-col gap-[14px]"
        aria-busy="true"
      >
        <Skeleton className="h-[170px] rounded-[24px]" />
        <Skeleton className="h-[170px] rounded-[24px]" />
      </div>
    );
  }

  if (!data.channels.length) {
    return (
      <div className="w-full pt-[28px]">
        <ConnectChannel>
          {t(
            'comments_connect',
            'Connect {{platforms}} to read and answer comments here.',
            { platforms: data.platforms.join(', ') }
          )}
        </ConnectChannel>
      </div>
    );
  }

  const failed = data.channels.filter((channel) => channel.failed);
  const [waiting, answered] = partition(
    data.comments,
    (comment) => comment.waiting
  );
  const list = (comments: Conversation[]) => (
    <ul className={listClassName}>
      {comments.map((comment) => (
        <CommentCard
          key={`${comment.channel}:${comment.id}`}
          comment={comment}
          channel={data.channels.find(({ id }) => id === comment.channel)!}
          onReply={(message) => reply(comment, message)}
        />
      ))}
    </ul>
  );

  return (
    <div className="w-full max-w-[760px] mx-auto flex flex-col gap-[24px] pt-[28px] mobile:pt-[8px]">
      {failed.length < data.channels.length && (
        <ResultHeadline>
          {waiting.length
            ? t('comments_waiting', 'Waiting for your reply: {{count}}', {
                count: waiting.length,
              })
            : t('comments_none_waiting', 'No comments are waiting for you')}
        </ResultHeadline>
      )}
      <div className="self-center">{again}</div>
      {failed.length > 0 && (
        <p role="alert" className="text-[14px] text-post0-muted">
          {t(
            'comments_channel_failed',
            'Could not read the comments of {{names}}. Try again, or connect it again on the Channels page.',
            {
              names: failed.map(({ name }) => name).join(', '),
              interpolation: { escapeValue: false },
            }
          )}
        </p>
      )}
      {waiting.length > 0 && list(waiting)}
      <Folds>
        {answered.length > 0 && (
          <Fold
            title={t('comments_answered', 'Answered')}
            aside={answered.length}
          >
            {list(answered)}
          </Fold>
        )}
        <Fold title={t('how_this_works', 'How this works')}>
          <div className={foldTextClassName}>
            <p>
              {t(
                'comments_how',
                'We read the newest comments under your last 25 posts when you open this page. Your reply shows up under the comment, in the name of your channel.'
              )}
            </p>
            <p>
              {t(
                'comments_how_stored',
                'Post0 does not keep the comments. A comment moves to Answered when the last reply is yours.'
              )}
            </p>
          </div>
        </Fold>
      </Folds>
    </div>
  );
};
