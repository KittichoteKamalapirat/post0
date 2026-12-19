'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { useToaster } from '@post0/react/toaster/toaster';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { getTimezone } from '../layout/set.timezone';
import { useUser } from '../layout/user.context';
import { McpClientIcon } from '../public-api/mcp.client.icons';
import { RowButton, SettingsCard, SettingsEmpty } from '../design/primitives';

type Grant = {
  id: string;
  organizationId: string;
  createdAt: string;
  oauthApp: {
    name: string;
    description?: string | null;
    picture?: { path: string } | null;
  };
};

const clients = ['ChatGPT', 'Claude', 'Claude Code', 'Codex'];

function useApprovedApps() {
  const fetch = useFetch();
  const user = useUser();
  const grants = useSWR<Grant[]>(
    user?.id ? ['approved-apps', user.id] : null,
    async () => {
      const response = await fetch('/user/approved-apps');
      if (!response.ok) throw new Error('Could not load connected apps');
      return response.json();
    }
  );
  const { data: workspaces } = useSWR<{ id: string; name: string }[]>(
    grants.data?.length ? 'organizations' : null,
    async () => {
      const response = await fetch('/user/organizations');
      if (!response.ok) throw new Error('Could not load workspaces');
      return response.json();
    }
  );
  return { grants, workspaces, current: user?.orgId };
}

export function ApprovedAppsComponent() {
  const fetch = useFetch();
  const toaster = useToaster();
  const t = useT();
  const {
    grants: { data, error, mutate },
    workspaces,
    current,
  } = useApprovedApps();
  const [pending, setPending] = useState<string>();
  if (error)
    return (
      <SettingsEmpty>
        {t('apps_load_error', 'Could not load connected apps.')}
      </SettingsEmpty>
    );
  if (!data) return null;
  if (!data.length)
    return (
      <SettingsEmpty>
        {t('no_approved_apps', 'No approved apps yet.')}
      </SettingsEmpty>
    );

  // Names are display labels, never authorization identities.
  const groups = new Map<string, Grant[]>();
  for (const grant of data) {
    const name = grant.oauthApp.name.trim();
    const key =
      clients.find((client) => client.toLowerCase() === name.toLowerCase()) ??
      name;
    const group = groups.get(key) ?? [];
    group.push(grant);
    groups.set(key, group);
  }

  async function revoke(grant: Grant, workspace: string) {
    const name = grant.oauthApp.name;
    if (
      !(await deleteDialog(
        t(
          'revoke_single_grant',
          `Revoke this ${name} connection for ${workspace}? Other connections will stay active.`,
          { name, workspace }
        )
      ))
    )
      return;
    setPending(grant.id);
    try {
      const response = await fetch(
        '/user/approved-apps/' + encodeURIComponent(grant.id),
        { method: 'DELETE' }
      );
      if (!response.ok) throw new Error('Revoke failed');
      await mutate((rows) => rows?.filter((row) => row.id !== grant.id), {
        revalidate: false,
      });
      toaster.show(
        t('access_revoked', 'Access revoked successfully'),
        'success'
      );
    } catch {
      toaster.show(t('failed_to_revoke', 'Failed to revoke access'), 'warning');
    } finally {
      setPending(undefined);
    }
  }

  return (
    <SettingsCard>
      {Array.from(groups, ([name, grants]) => {
        const picture = grants[0].oauthApp.picture?.path;
        const icon = (
          <span
            aria-hidden
            className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-post0-fill text-post0-ink"
          >
            {clients.includes(name) ? (
              <McpClientIcon client={name} size={24} />
            ) : picture ? (
              <img
                src={picture}
                alt=""
                className="rounded-full w-full h-full object-cover"
              />
            ) : (
              name[0]?.toUpperCase() || '?'
            )}
          </span>
        );
        const multiple = grants.length > 1;
        const rows = grants.map((grant) => {
          const workspace =
            workspaces?.find((item) => item.id === grant.organizationId)
              ?.name ||
            (grant.organizationId === current
              ? t('this_workspace', 'This workspace')
              : t('other_workspace', 'Other workspace'));
          const date = new Date(grant.createdAt).toLocaleString(undefined, {
            timeZone: getTimezone(),
            dateStyle: 'medium',
            timeStyle: multiple ? 'medium' : 'short',
          });
          return (
            <div
              key={grant.id}
              className="flex items-center gap-[12px] px-[18px] py-[12px]"
            >
              {!multiple && icon}
              <div className="flex-1 min-w-0">
                <div className="text-[14px] font-[500] text-post0-ink break-words">
                  {multiple ? workspace : name}
                </div>
                {grant.oauthApp.description && (
                  <div className="text-post0-muted text-[12.5px] break-words">
                    {grant.oauthApp.description}
                  </div>
                )}
                <div className="text-post0-muted text-[12.5px]">
                  {!multiple && workspace + ' · '}
                  {t('authorized_on', 'Authorized on')} {date}
                </div>
              </div>
              <RowButton
                disabled={!!pending}
                onClick={() => revoke(grant, workspace)}
              >
                {t('revoke', 'Revoke')}
              </RowButton>
            </div>
          );
        });
        if (!multiple) return <div key={name}>{rows}</div>;
        return (
          <details key={name} className="group">
            <summary className="flex cursor-pointer items-center gap-[12px] px-[18px] py-[12px] list-none [&::-webkit-details-marker]:hidden">
              {icon}
              <div className="flex-1 min-w-0">
                <div className="text-[14px] font-[500] text-post0-ink truncate">
                  {name}
                </div>
                <div className="text-post0-muted text-[12.5px]">
                  {grants.length} {t('app_connections', 'connections')}
                </div>
              </div>
              <ChevronDown
                aria-hidden
                size={18}
                className="group-open:rotate-180"
              />
            </summary>
            <div className="ml-[52px] mobile:ml-0 divide-y divide-post0-line">
              {rows}
            </div>
          </details>
        );
      })}
    </SettingsCard>
  );
}
