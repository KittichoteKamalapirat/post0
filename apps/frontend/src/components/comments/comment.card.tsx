'use client';

import { FC, FormEvent, useId, useState } from 'react';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { newDayjs } from '@post0/frontend/components/layout/set.timezone';
import {
  fieldTextareaClassName,
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
import { resultCardClassName } from '@post0/frontend/components/design/result';
import { webUrl } from '@post0/frontend/components/inspiration/inspiration.types';
import { ChannelAvatar } from '@post0/frontend/components/ui/channel.avatar.component';
import type {
  CommentChannel,
  CommentReply,
  Conversation,
} from '@post0/frontend/components/comments/comments.types';

const Said: FC<{ reply: CommentReply; className?: string }> = ({
  reply,
  className,
}) => {
  const t = useT();
  return (
    <div className={className}>
      <p className="text-[14px] text-post0-muted">
        <span className="font-[700] text-post0-ink">
          {reply.own
            ? t('comments_you', 'You')
            : reply.author || t('comments_someone', 'Someone')}
        </span>{' '}
        {newDayjs(reply.createdAt).fromNow()}
      </p>
      <p className="mt-[2px] text-[16px] leading-[1.45] whitespace-pre-wrap">
        {reply.text}
      </p>
    </div>
  );
};

// One comment with its answers, and the box to answer it. Everything in it is a
// stranger's words, so it is only ever shown as text.
export const CommentCard: FC<{
  comment: Conversation;
  channel: CommentChannel;
  // the error to show, or nothing when the reply is on the platform
  onReply: (message: string) => Promise<string | undefined>;
}> = ({ comment, channel, onReply }) => {
  const t = useT();
  const field = useId();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const link = webUrl(comment.post.url);
  const person = comment.author || t('comments_someone', 'Someone');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending || !message.trim()) {
      return;
    }
    setSending(true);
    setError(undefined);
    const refused = await onReply(message.trim());
    setSending(false);
    setError(refused);
    if (!refused) {
      setMessage('');
      setOpen(false);
    }
  };

  return (
    <li
      className={clsx(
        resultCardClassName,
        'min-w-0 flex gap-[16px] [overflow-wrap:anywhere]'
      )}
    >
      <div className="shrink-0">
        <ChannelAvatar
          integration={{ ...channel, picture: channel.picture || '' }}
          on={true}
        />
      </div>
      <div className="flex-1 min-w-0">
        <p className="flex gap-[8px] text-[14px] text-post0-muted">
          <span className="min-w-0 truncate">
            {comment.post.text || t('comments_your_post', 'Your post')}
          </span>
          {link && (
            <a
              href={link}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 underline"
            >
              {t('comments_open_post', 'Open post')}
            </a>
          )}
        </p>
        <Said reply={comment} className="mt-[8px]" />
        {comment.replies.map((reply) => (
          <Said
            key={reply.id}
            reply={reply}
            className="mt-[12px] ps-[14px] border-s-2 border-post0-line"
          />
        ))}
        {open ? (
          <form onSubmit={submit} className="mt-[16px]">
            <label htmlFor={field} className="text-[14px] font-[600]">
              {t('comments_reply_to', 'Reply to {{name}}', {
                name: person,
                interpolation: { escapeValue: false },
              })}
            </label>
            <textarea
              id={field}
              autoFocus
              value={message}
              maxLength={channel.replyMaxLength}
              disabled={sending}
              onChange={(event) => setMessage(event.target.value)}
              className={clsx(
                fieldTextareaClassName,
                'mt-[6px] w-full !min-h-[88px] !text-[16px]'
              )}
            />
            {error && (
              <p
                role="alert"
                className="mt-[6px] text-[14px] text-post0-accent"
              >
                {error}
              </p>
            )}
            <div className="mt-[10px] flex gap-[10px]">
              <button
                type="submit"
                disabled={sending || !message.trim()}
                className={`${pillPrimaryClassName} inline-flex h-[44px] px-[20px] text-[14px]`}
              >
                {sending
                  ? t('comments_sending', 'Sending')
                  : t('comments_send', 'Send reply')}
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => setOpen(false)}
                className={`${pillOutlineClassName} inline-flex h-[44px] px-[20px] text-[14px]`}
              >
                {t('cancel', 'Cancel')}
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            aria-label={t('comments_reply_to', 'Reply to {{name}}', {
              name: person,
              interpolation: { escapeValue: false },
            })}
            onClick={() => setOpen(true)}
            className={`${pillOutlineClassName} mt-[16px] inline-flex h-[44px] px-[20px] text-[14px]`}
          >
            {t('comments_reply', 'Reply')}
          </button>
        )}
      </div>
    </li>
  );
};
