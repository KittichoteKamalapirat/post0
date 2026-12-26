'use client';

import { FC } from 'react';
import { ExternalLink } from 'lucide-react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { RowButton } from '@post0/frontend/components/design/primitives';
import { webUrl } from '@post0/frontend/components/inspiration/inspiration.types';
import { ListenerMatch } from '@post0/frontend/components/listening/listening.types';
import { useActionLabel } from '@post0/frontend/components/listening/use.listeners';

// One conversation worth answering. The idea comes first, what was read is
// under it. Everything here is a stranger's words or made from them, so it is
// only ever shown as text.
export const MatchCard: FC<{
  match: ListenerMatch;
  onCopy: () => void;
  onUsed: () => void;
  onDismiss: () => void;
}> = ({ match, onCopy, onUsed, onDismiss }) => {
  const t = useT();
  const link = webUrl(match.url);
  const named = useActionLabel(match.idea);
  const openText = t('listening_open', 'Open conversation');
  const copyText = t('listening_copy_idea', 'Copy idea');
  const usedText = match.usedAt
    ? t('listening_mark_unused', 'Mark not used')
    : t('listening_mark_used', 'Mark used');
  const dismissText = t('listening_dismiss', 'Dismiss');

  return (
    <li className="min-w-0 flex flex-col gap-[12px] p-[16px] rounded-[12px] bg-white border border-post0-line [overflow-wrap:anywhere]">
      <div className="flex items-center gap-[8px] min-w-0 text-[12.5px] text-post0-muted">
        <span className="flex-1 min-w-0 truncate">{match.site}</span>
        {!!match.usedAt && (
          <span className="shrink-0 h-[24px] px-[10px] rounded-full bg-post0-fill font-[700] leading-[24px] text-post0-green-ink">
            {t('listening_used', 'Used')}
          </span>
        )}
        <span className="shrink-0 h-[24px] px-[10px] rounded-full bg-post0-fill leading-[24px] text-post0-ink tabular-nums">
          {t('listening_score', 'Match {{score}}/100', { score: match.score })}
        </span>
      </div>
      <p className="text-[18px] leading-[1.35] font-[700] tracking-[-0.01em] text-post0-ink">
        {match.idea}
      </p>
      <div className="flex flex-col gap-[6px] pt-[12px] border-t border-post0-hair">
        <div className="text-[13.5px] leading-[1.4] font-[600] text-post0-ink line-clamp-2">
          {match.title}
        </div>
        {!!match.snippet && (
          <p className="text-[13px] leading-[1.45] text-post0-muted line-clamp-3">
            {match.snippet}
          </p>
        )}
        {link && (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            aria-label={named(openText)}
            className="self-start inline-flex items-center gap-[6px] min-h-[32px] mobile:min-h-[40px] rounded-[6px] text-[13px] font-[600] text-post0-ink underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
          >
            {openText}
            <ExternalLink size={14} aria-hidden />
          </a>
        )}
      </div>
      <div className="mt-auto flex flex-wrap gap-[8px]">
        <RowButton aria-label={named(copyText)} onClick={onCopy}>
          {copyText}
        </RowButton>
        <RowButton aria-label={named(usedText)} onClick={onUsed}>
          {usedText}
        </RowButton>
        <RowButton aria-label={named(dismissText)} onClick={onDismiss}>
          {dismissText}
        </RowButton>
      </div>
    </li>
  );
};
