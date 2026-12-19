'use client';

import { useState, type FormEvent } from 'react';
import { useToaster } from '@post0/react/toaster/toaster';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useUser } from '../layout/user.context';
import { WorkspaceActions } from './workspace-actions';

export function WorkspaceName() {
  const user = useUser();
  const fetch = useFetch();
  const t = useT();
  const toast = useToaster();
  const owner = user?.role === 'SUPERADMIN' && !user.post0Guest;
  const { data, mutate, error } = useSWR<{ id: string; name: string }[]>(
    owner ? 'organizations' : null, async () => {
      const response = await fetch('/user/organizations');
      if (!response.ok) throw new Error();
      return response.json();
    }
  );
  const current = data?.find(org => org.id === user?.orgId);
  const [draft, setDraft] = useState<string>();
  const [status, setStatus] = useState<'saving' | 'error'>();
  if (!owner) return null;
  const name = (draft ?? current?.name ?? '').trim();
  const disabled = !current || !name || name === current.name || status === 'saving';
  async function save(event: FormEvent) {
    event.preventDefault();
    if (disabled || !current) return;
    setStatus('saving');
    try {
      const response = await fetch('/user/workspace-name', {
        method: 'POST', body: JSON.stringify({ orgId: current.id, name }),
      });
      if (!response.ok) throw new Error();
      const updated = await response.json();
      if (updated.id !== current.id || updated.name !== name) throw new Error();
      await mutate(orgs => orgs?.map(org => org.id === current.id ? { ...org, name } : org), false);
      setDraft(undefined);
      setStatus(undefined);
      toast.show(t('workspace_name_saved', 'Workspace name updated.'), 'success');
    } catch {
      setStatus('error');
    }
  }
  return (
    <>
      <form className="mb-[28px] flex flex-col gap-[10px]" onSubmit={save}>
        <label htmlFor="workspace-name" className="font-[600] text-[18px]">{t('workspace_name', 'Workspace name')}</label>
        <div className="flex gap-[10px]">
          <input id="workspace-name" className="flex-1 min-w-0 bg-white border border-post0-line rounded-[10px] px-[12px] h-[42px]"
            maxLength={80} required disabled={!current || status === 'saving'} value={draft ?? current?.name ?? ''}
            onChange={event => { setDraft(event.target.value); setStatus(undefined); }} />
          <button disabled={disabled} className="bg-post0-ink text-white px-[18px] rounded-full font-[600] disabled:opacity-40">
            {status === 'saving' ? t('saving', 'Saving…') : t('save', 'Save')}
          </button>
        </div>
        <p role="status" className="text-[13px] text-post0-muted">
          {status === 'error' || (error && !current) ? t('workspace_name_error', 'Couldn’t update the workspace. Refresh and try again.')
            : t('workspace_name_hint', 'Everyone in this workspace will see this name.')}
        </p>
      </form>
      {current && <WorkspaceActions current={current} disabled={status === 'saving'} />}
    </>
  );
}
