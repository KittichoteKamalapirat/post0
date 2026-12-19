'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { RowButton, SettingsRow, SettingsSection } from '../design/primitives';

type Workspace = { id: string; name: string };
type Actions = {
  orgId: string;
  deleteBlocked: string | null;
  impact?: { channels: number; scheduledPosts: number };
  mergeSources: Workspace[];
};

function useWorkspaceActions(orgId: string) {
  const fetch = useFetch();
  return useSWR<Actions>(['workspace-actions', orgId], async () => {
    const response = await fetch('/user/workspace-actions');
    if (!response.ok) throw new Error();
    const actions = await response.json();
    if (actions.orgId !== orgId) throw new Error();
    return actions;
  });
}

export function WorkspaceActions({ current, disabled }: { current: Workspace; disabled: boolean }) {
  const fetch = useFetch();
  const t = useT();
  const { data, error, mutate } = useWorkspaceActions(current.id);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const remove = t('delete_workspace', 'Delete workspace');
  const merge = t('merge_workspace', 'Merge workspace');

  function guestLabel(source: Workspace) {
    const duplicate = source.name === current.name ||
      data?.mergeSources.some(other => other.id !== source.id && other.name === source.name);
    return duplicate ? `${source.name} · ${source.id.slice(-6)}` : source.name;
  }

  function deletionMessage() {
    const { channels = 0, scheduledPosts = 0 } = data?.impact ?? {};
    const effects = [];
    if (channels) effects.push(channels === 1
      ? t('workspace_disconnect_one', 'Post0 will disconnect 1 channel.')
      : t('workspace_disconnect_many', 'Post0 will disconnect {{total}} channels.', { total: channels }));
    if (scheduledPosts) effects.push(scheduledPosts === 1
      ? t('workspace_cancel_one', '1 scheduled post will be canceled.')
      : t('workspace_cancel_many', '{{total}} scheduled posts will be canceled.', { total: scheduledPosts }));
    effects.push(t('workspace_delete_content', 'Drafts and media will be permanently deleted. Your social accounts, published posts and other workspaces will stay intact.'));
    return effects.join(' ');
  }

  async function confirmAction(source?: Workspace) {
    if (busy || disabled || !data || error || (!source && data.deleteBlocked !== null)) return;
    setBusy(true);
    setFailure('');
    const fallback = t('workspace_action_error', 'Couldn’t update your workspaces. Refresh and try again.');
    try {
      const approved = source
        ? await deleteDialog(
            t('workspace_merge_description', 'Move channels, drafts, uploads and saved links from “{{source}}” into “{{target}}”. This removes the guest workspace and can’t be undone.', { source: guestLabel(source), target: current.name }),
            merge, t('workspace_merge_title', 'Merge guest workspace?'),
            t('workspace_keep_separate', 'Keep separate')
          )
        : await deleteDialog(
            deletionMessage(),
            remove, t('workspace_delete_title', 'Delete “{{name}}”?', { name: current.name }),
            undefined, true
          );
      if (!approved) {
        setBusy(false);
        return;
      }

      const response = await fetch(source ? '/user/merge-workspace' : '/user/delete-workspace', {
        method: 'POST',
        body: JSON.stringify(source ? { orgId: current.id, sourceId: source.id } : { orgId: current.id, impact: data.impact }),
      });
      const result = await response.json();
      if (!response.ok) {
        setFailure(typeof result?.message === 'string' ? result.message : fallback);
        setBusy(false);
        await mutate();
        return;
      }
      if (!result?.orgId || (result.orgId === current.id) !== Boolean(source)) throw new Error();
      window.location.reload();
    } catch {
      setBusy(false);
      setFailure(fallback);
    }
  }

  if (error) return <p role="alert">{t('workspace_actions_unavailable', 'Workspace actions unavailable. Refresh the page to try again.')}</p>;
  if (!data) return null;
  return (
    <div className="mb-[28px] flex flex-col gap-[12px] break-words">
      <SettingsSection title={t('workspace_actions', 'Workspace actions')}>
        {data.mergeSources.map(source => (
          <SettingsRow key={source.id} stack label={guestLabel(source)}
            description={t('workspace_merge_hint', 'Move guest channels, drafts and uploads into “{{name}}”.', { name: current.name })}>
            <RowButton disabled={disabled || busy} onClick={() => confirmAction(source)}>{merge}</RowButton>
          </SettingsRow>
        ))}
        <SettingsRow stack label={remove}
          description={data.deleteBlocked ?? t('workspace_delete_hint', 'Permanently remove “{{name}}” and its content.', { name: current.name })}>
          <RowButton className="!text-post0-accent" disabled={disabled || busy || data.deleteBlocked !== null}
            onClick={() => confirmAction()}>{t('delete', 'Delete')}</RowButton>
        </SettingsRow>
      </SettingsSection>
      {failure && <p role="alert" className="text-[13px] text-post0-accent">{failure}</p>}
    </div>
  );
}
