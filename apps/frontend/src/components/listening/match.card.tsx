'use client';

import { FC, useState } from 'react';
import clsx from 'clsx';
import Link from 'next/link';
import { useClickOutside } from '@mantine/hooks';
import { Ellipsis } from 'lucide-react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useVariables } from '@post0/react/helpers/variable.context';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
import {
  resultCardClassName,
  scoreBand,
} from '@post0/frontend/components/design/result';
import { webUrl } from '@post0/frontend/components/inspiration/inspiration.types';
import { ListenerMatch } from '@post0/frontend/components/listening/listening.types';
import { useActionLabel } from '@post0/frontend/components/listening/use.listeners';

const menuItemClassName =
  'w-full min-h-[44px] flex items-center px-[12px] rounded-[10px] text-start text-[15px] text-post0-ink outline-none hover:bg-post0-hover focus-visible:ring-2 focus-visible:ring-post0-ink';

// One conversation worth answering: how well it fits, the idea, and one thing to
// do. Everything here is a stranger's words or made from them, so it is only
// ever shown as text.
export const MatchCard: FC<{
  match: ListenerMatch;
  // the first idea has the one solid button of the list
  first: boolean;
  onCopy: () => void;
  onUsed: () => void;
  onDismiss: () => void;
}> = ({ match, first, onCopy, onUsed, onDismiss }) => {
  const t = useT();
  const { createEnabled } = useVariables();
  const [open, setOpen] = useState(false);
  const menu = useClickOutside<HTMLDetailsElement>(() => setOpen(false));
  const link = webUrl(match.url);
  // the Create page takes 500 characters. The cut can leave half of an emoji,
  // which cannot be written in an address
  const idea = match.idea.slice(0, 500).replace(/\p{Surrogate}/gu, '');
  const video = `/create?idea=${encodeURIComponent(idea)}&format=tips`;
  const named = useActionLabel(match.idea);
  const openText = t('listening_open', 'Open conversation');
  const videoText = t('listening_make_video', 'Make a video');
  const copyText = t('listening_copy_idea', 'Copy idea');
  const usedText = match.usedAt
    ? t('listening_mark_unused', 'Mark not used')
    : t('listening_mark_used', 'Mark used');
  const dismissText = t('listening_dismiss', 'Dismiss');
  const mainClassName = clsx(
    first ? pillPrimaryClassName : pillOutlineClassName,
    'flex flex-1 min-h-[48px] px-[20px] text-[16px]'
  );
  const pick = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  return (
    <li
      className={clsx(
        resultCardClassName,
        'min-w-0 flex gap-[12px] sm:gap-[18px] [overflow-wrap:anywhere]'
      )}
    >
      <span
        role="img"
        aria-label={t('listening_score', 'Match {{score}}/100', {
          score: match.score,
        })}
        title={t('listening_score', 'Match {{score}}/100', {
          score: match.score,
        })}
        className={clsx(
          'shrink-0 w-[40px] text-[30px] leading-[1] font-[700] tracking-[-0.04em] tabular-nums sm:w-[48px] sm:text-[34px]',
          scoreBand(match.score).className
        )}
      >
        {match.score}
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-[19px] leading-[1.3] font-[700] tracking-[-0.01em] text-post0-ink">
          {match.idea}
        </p>
        <p className="mt-[6px] flex items-center gap-[8px] text-[14px] leading-[1.45] text-post0-muted">
          <span className="min-w-0 truncate">{match.title}</span>
          <span className="shrink-0">{match.site}</span>
          {!!match.usedAt && (
            <span className="shrink-0 h-[24px] px-[10px] rounded-full bg-post0-fill text-[12.5px] font-[700] leading-[24px] text-post0-green-ink">
              {t('listening_used', 'Used')}
            </span>
          )}
        </p>
        <div className="mt-[16px] flex items-center gap-[10px]">
          {createEnabled ? (
            <Link
              href={video}
              prefetch={false}
              aria-label={named(videoText)}
              className={mainClassName}
            >
              {videoText}
            </Link>
          ) : (
            <button
              type="button"
              aria-label={named(copyText)}
              onClick={onCopy}
              className={mainClassName}
            >
              {copyText}
            </button>
          )}
          <details
            ref={menu}
            open={open}
            onToggle={(event) => setOpen(event.currentTarget.open)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && open) {
                setOpen(false);
                menu.current?.querySelector('summary')?.focus();
              }
            }}
            className="relative shrink-0"
          >
            <summary
              aria-label={named(t('listening_more', 'More'))}
              className="w-[48px] h-[48px] flex cursor-pointer list-none items-center justify-center rounded-full border border-post0-line bg-white text-post0-ink outline-none hover:bg-post0-hover focus-visible:ring-2 focus-visible:ring-post0-ink [&::-webkit-details-marker]:hidden"
            >
              <Ellipsis size={18} aria-hidden />
            </summary>
            <div className="absolute end-0 top-[54px] z-[10] w-[210px] p-[6px] rounded-[16px] bg-white border border-post0-line shadow-menu">
              {link && (
                <a
                  href={link}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={named(openText)}
                  onClick={() => setOpen(false)}
                  className={menuItemClassName}
                >
                  {openText}
                </a>
              )}
              {createEnabled && (
                <button
                  type="button"
                  aria-label={named(copyText)}
                  onClick={pick(onCopy)}
                  className={menuItemClassName}
                >
                  {copyText}
                </button>
              )}
              <button
                type="button"
                aria-label={named(usedText)}
                onClick={pick(onUsed)}
                className={menuItemClassName}
              >
                {usedText}
              </button>
              <button
                type="button"
                aria-label={named(dismissText)}
                onClick={pick(onDismiss)}
                className={menuItemClassName}
              >
                {dismissText}
              </button>
            </div>
          </details>
        </div>
      </div>
    </li>
  );
};
