'use client';

import { FC, useState } from 'react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  RowButton,
  Switch,
} from '@post0/frontend/components/design/primitives';
import {
  checkState,
  Listener,
  shortTime,
} from '@post0/frontend/components/listening/listening.types';
import { useActionLabel } from '@post0/frontend/components/listening/use.listeners';

const CheckStatus: FC<{ run: Listener['lastRun'] }> = ({ run }) => {
  const t = useT();
  const state = checkState(run);

  return (
    <div
      role="status"
      className="text-[13px] leading-[1.45] text-post0-muted [overflow-wrap:anywhere]"
    >
      {state.kind === 'never' && t('listening_not_checked', 'Not checked yet.')}
      {state.kind === 'checking' && (
        <span className="flex items-center gap-[8px] text-post0-ink">
          <span
            aria-hidden
            className="w-[8px] h-[8px] shrink-0 rounded-full bg-post0-green animate-pulse"
          />
          {t(
            'listening_checking',
            'Checking now. This can take a few minutes.'
          )}
        </span>
      )}
      {state.kind === 'failed' && (
        <span className="text-post0-accent">{state.error}</span>
      )}
      {state.kind === 'checked' && (
        <>
          <p>
            {t('listening_checked', 'Checked {{when}}.', {
              when: shortTime(state.checkedAt),
              interpolation: { escapeValue: false },
            })}{' '}
            {t('listening_read', 'Read {{count}} new conversations.', {
              count: state.found,
            })}
          </p>
          {state.unavailable.length > 0 && (
            <p className="text-post0-amber">
              {t('listening_no_answer', '{{sources}} did not answer.', {
                sources: state.unavailable.join(', '),
                interpolation: { escapeValue: false },
              })}
            </p>
          )}
        </>
      )}
    </div>
  );
};

export const ListenerCard: FC<{
  listener: Listener;
  onToggle: () => Promise<void>;
  onCheck: () => Promise<void>;
  onEdit: () => void;
  onDelete: () => Promise<void>;
}> = ({ listener, onToggle, onCheck, onEdit, onDelete }) => {
  const t = useT();
  const [pending, setPending] = useState(false);
  const state = checkState(listener.lastRun);
  const named = useActionLabel(listener.name);
  const checkText =
    state.kind === 'failed'
      ? t('try_again', 'Try again')
      : t('listening_check_now', 'Check now');

  const change = async (action: () => Promise<void>) => {
    setPending(true);
    await action();
    setPending(false);
  };

  return (
    <li className="min-w-0 flex flex-col gap-[12px] p-[16px] rounded-[12px] bg-white border border-post0-line">
      <div className="flex items-start gap-[12px]">
        <div className="flex-1 min-w-0">
          <h3 className="text-[15px] font-[700] text-post0-ink truncate">
            {listener.name}
          </h3>
          <p className="mt-[2px] text-[13px] leading-[1.45] text-post0-muted line-clamp-2 [overflow-wrap:anywhere]">
            {listener.description}
          </p>
        </div>
        <span className="shrink-0 h-[22px] flex items-center gap-[8px] text-[12.5px] text-post0-muted">
          {listener.active
            ? t('listening_on', 'On')
            : t('listening_off', 'Off')}
          <Switch
            on={listener.active}
            disabled={pending}
            label={t('listening_switch', 'Check {{name}} once a day', {
              name: listener.name,
              interpolation: { escapeValue: false },
            })}
            onChange={() => void change(onToggle)}
          />
        </span>
      </div>
      <CheckStatus run={listener.lastRun} />
      <div className="mt-auto flex flex-wrap gap-[8px]">
        {listener.active && (
          <RowButton
            aria-label={named(checkText)}
            disabled={pending || state.kind === 'checking'}
            onClick={() => void change(onCheck)}
          >
            {checkText}
          </RowButton>
        )}
        <RowButton aria-label={named(t('edit', 'Edit'))} onClick={onEdit}>
          {t('edit', 'Edit')}
        </RowButton>
        <RowButton
          aria-label={named(t('delete', 'Delete'))}
          disabled={pending}
          onClick={() => void change(onDelete)}
        >
          {t('delete', 'Delete')}
        </RowButton>
      </div>
    </li>
  );
};
