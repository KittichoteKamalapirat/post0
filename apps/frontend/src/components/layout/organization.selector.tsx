'use client';

import React, { FC, useCallback, useMemo } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { Menu } from '@mantine/core';
import { Check, ChevronDown, Edit2, Briefcase } from 'lucide-react';
import Link from 'next/link';
import { useToaster } from '@post0/react/toaster/toaster';

type Workspace = { name: string; id: string; users?: { role: string }[] };

export const OrganizationSelector: FC<{ asOpenSelect?: boolean }> = ({
  asOpenSelect,
}) => {
  const t = useT();
  const fetch = useFetch();
  const toast = useToaster();
  const [switching, setSwitching] = React.useState(false);
  const user = useUser();
  const load = useCallback(async () => {
    const response = await fetch('/user/organizations');
    if (!response.ok) throw new Error('Could not load workspaces');
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Invalid workspace list');
    return rows;
  }, [fetch]);
  const { isLoading, data } = useSWR<Workspace[]>('organizations', load, {
    revalidateIfStale: false,
    revalidateOnFocus: false,
    refreshWhenOffline: false,
    refreshWhenHidden: false,
    revalidateOnReconnect: false,
  });
  const current = useMemo(() => {
    return data?.find(d => d.id === user?.orgId);
  }, [data, user?.orgId]);
  async function switchTo(org: Workspace) {
    if (switching || org.id === user?.orgId) return;
    setSwitching(true);
    try {
      const response = await fetch('/user/change-org', {
        method: 'POST', body: JSON.stringify({ id: org.id }),
      });
      if (!response.ok) throw new Error();
      window.location.reload();
    } catch {
      setSwitching(false);
      toast.show(t('workspace_switch_failed', 'Could not switch workspaces. Try again.'), 'warning');
    }
  }

  if (isLoading || !data?.length) return null;
  const canRename = user?.role === 'SUPERADMIN' && !user.post0Guest && current;
  const label = data.length > 1 ? t('switch_workspace', 'Switch workspace') : t('settings_workspace', 'Workspace');
  if (asOpenSelect) {
    if (data.length < 2) return null;
    return (
      <div className="flex flex-col gap-[10px] max-w-[500px] mx-auto mb-[10px] p-[12px]">
        <strong>{label}</strong>
        {data.filter(org => org.id !== user?.orgId).map(org => (
          <button type="button" key={org.id} onClick={() => switchTo(org)} disabled={switching}
            className="truncate text-start rounded-[8px] p-[10px] hover:bg-post0-fill">
            {org.name} {org.users?.[0]?.role && '(' + org.users[0].role + ')'}
          </button>
        ))}
      </div>
    );
  }
  if (data.length === 1 && !canRename) return null;

  return (
    <Menu withinPortal position="bottom-end" width={260} radius={12} shadow="md" zIndex={210}
      styles={{
        dropdown: { borderColor: 'var(--post0-line)', padding: 5 },
        item: { borderRadius: 8, color: 'var(--post0-ink)', '&[data-hovered]': { background: 'var(--post0-fill)' } },
      }}>
      <Menu.Target>
        <button type="button" disabled={switching} aria-label={label + (current ? ', ' + current.name : '')}
          className="flex items-center gap-[6px] rounded-full px-[4px] h-[30px] mobile:h-[38px] text-[13px] focus-visible:ring-2 focus-visible:ring-post0-ink">
          <Briefcase size={16} aria-hidden />
          <span className="max-w-[180px] truncate mobile:hidden">{current?.name}</span>
          <ChevronDown size={14} aria-hidden />
        </button>
      </Menu.Target>
      <Menu.Dropdown className="max-h-[70vh] overflow-auto">
        <Menu.Label>{label}</Menu.Label>
        {data.map(org => (
          <Menu.Item key={org.id} onClick={() => switchTo(org)}
            rightSection={org.id === current?.id ? <Check size={16} aria-label={t('current_workspace', 'Current workspace')} /> : null}>
            <span className="block break-words">{org.name}</span>
          </Menu.Item>
        ))}
        {canRename && (
          <>
            <Menu.Divider />
            <Menu.Item component={Link} href="/settings?tab=global_settings#workspace-name" icon={<Edit2 size={15} />}>
              {t('rename_workspace', 'Rename workspace')}
            </Menu.Item>
          </>
        )}
      </Menu.Dropdown>
    </Menu>
  );
};
