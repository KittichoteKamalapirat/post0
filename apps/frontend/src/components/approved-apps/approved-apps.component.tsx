'use client';

import { FC, useCallback } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { useToaster } from '@post0/react/toaster/toaster';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { getTimezone } from '@post0/frontend/components/layout/set.timezone';
import {
  RowButton,
  SettingsCard,
  SettingsEmpty,
} from '@post0/frontend/components/design/primitives';

const useApprovedApps = () => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    return (await fetch('/user/approved-apps')).json();
  }, []);
  return useSWR('approved-apps', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
  });
};

export const ApprovedAppsComponent: FC = () => {
  const fetch = useFetch();
  const toaster = useToaster();
  const t = useT();
  const { data: apps, mutate } = useApprovedApps();

  const revokeApp = useCallback(
    (app: any) => async () => {
      if (
        await deleteDialog(
          t(
            'are_you_sure_revoke_access',
            `Are you sure you want to revoke access for ${app.oauthApp?.name}?`,
            { name: app.oauthApp?.name }
          )
        )
      ) {
        try {
          await fetch(`/user/approved-apps/${app.id}`, {
            method: 'DELETE',
          });
          toaster.show(
            t('access_revoked', 'Access revoked successfully'),
            'success'
          );
          mutate();
        } catch {
          toaster.show(t('failed_to_revoke', 'Failed to revoke access'), 'warning');
        }
      }
    },
    []
  );

  if (apps === undefined) {
    return null;
  }

  if (!apps?.length) {
    return (
      <SettingsEmpty>{t('no_approved_apps', 'No approved apps yet.')}</SettingsEmpty>
    );
  }

  return (
    <SettingsCard>
      {apps.map((app: any) => (
        <div
          key={app.id}
          className="px-[18px] py-[12px] flex items-center gap-[16px] mobile:flex-col mobile:items-stretch mobile:gap-[10px]"
        >
          <div className="flex-1 min-w-0 flex items-center gap-[12px]">
            {app.oauthApp?.picture?.path ? (
              <img
                src={app.oauthApp.picture.path}
                alt={app.oauthApp.name}
                className="shrink-0 w-[40px] h-[40px] rounded-full object-cover"
              />
            ) : (
              <div className="shrink-0 w-[40px] h-[40px] rounded-full bg-post0-fill flex items-center justify-center text-post0-muted">
                {app.oauthApp?.name?.[0]?.toUpperCase() || '?'}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[14px] font-[500] text-post0-ink truncate">
                {app.oauthApp?.name}
              </div>
              {app.oauthApp?.description && (
                <div className="text-post0-muted text-[12.5px] leading-[1.4]">
                  {app.oauthApp.description}
                </div>
              )}
              <div className="text-post0-muted text-[12.5px] leading-[1.4]">
                {t('authorized_on', 'Authorized on')}{' '}
                {new Date(app.createdAt).toLocaleDateString(undefined, {
                  timeZone: getTimezone(),
                })}
              </div>
            </div>
          </div>
          <RowButton onClick={revokeApp(app)} className="self-start">
            {t('revoke', 'Revoke')}
          </RowButton>
        </div>
      ))}
    </SettingsCard>
  );
};
