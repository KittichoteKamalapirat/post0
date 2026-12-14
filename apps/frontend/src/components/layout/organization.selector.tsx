'use client';

import React, { FC, useCallback, useMemo } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { useT } from '@post0/react/translation/get.transation.service.client';
import clsx from 'clsx';
export const OrganizationSelector: FC<{ asOpenSelect?: boolean }> = ({
  asOpenSelect,
}) => {
  const t = useT();
  const fetch = useFetch();
  const user = useUser();
  const load = useCallback(async () => {
    return await (await fetch('/user/organizations')).json();
  }, []);
  const { isLoading, data } = useSWR('organizations', load, {
    revalidateIfStale: false,
    revalidateOnFocus: false,
    refreshWhenOffline: false,
    refreshWhenHidden: false,
    revalidateOnReconnect: false,
  });
  const current = useMemo(() => {
    return data?.find((d: any) => d.id === user?.orgId);
  }, [data, user?.orgId]);
  const withoutCurrent = useMemo(() => {
    return data?.filter((d: any) => d.id !== user?.orgId);
  }, [current, data]);
  const changeOrg = useCallback(
    (org: { name: string; id: string }) => async () => {
      await fetch('/user/change-org', {
        method: 'POST',
        body: JSON.stringify({
          id: org.id,
        }),
      });
      window.location.reload();
    },
    []
  );
  if (isLoading || (!isLoading && data?.length === 1)) {
    return null;
  }
  return (
    <>
      <div className="hover:text-newTextColor">
        <div className="group text-[12px] relative">
          {asOpenSelect && (
            <div className="bg-btnPrimary !flex !relative max-w-[500px] mx-auto py-[12px] px-[12px]">Select Organization</div>
          )}
          {!asOpenSelect && data?.length > 1 && (
            <label className="relative flex items-center gap-[6px] cursor-pointer rounded-full focus-within:ring-2 focus-within:ring-post0-ink">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
                <path d="M3 21h18M5 21V4h10v17m0-13h4v13M8 8h4m-4 4h4m-4 4h4" />
              </svg>
              <span className="max-w-[180px] truncate mobile:hidden">{current?.name}</span>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" aria-hidden>
                <path d="M2 4l4 4 4-4" />
              </svg>
              <select
                aria-label={t('switch_workspace', 'Switch workspace')}
                className="absolute inset-0 w-full h-full cursor-pointer opacity-0"
                value={user?.orgId}
                onChange={event => {
                  const next = data.find((org: { id: string }) => org.id === event.target.value);
                  if (next && next.id !== user?.orgId) changeOrg(next)();
                }}
              >
                {data.map((org: { id: string; name: string }) => (
                  <option key={org.id} value={org.id}>{org.name}</option>
                ))}
              </select>
            </label>
          )}
          {asOpenSelect && data?.length > 1 && (
            <div
              className={clsx(
                'hidden py-[12px] px-[12px] group-hover:flex absolute top-[100%] end-0 w-max max-w-[400px] bg-third border-tableBorder border gap-[12px] cursor-pointer flex-col',
                asOpenSelect ? '!flex !relative max-w-[500px] mx-auto mb-[10px]' : '',
              )}
            >
              {withoutCurrent?.map(
                (org: {
                  name: string;
                  id: string;
                  users: { role: 'SUPERADMIN' | 'ADMIN' | 'USER' }[];
                }) => (
                  <div
                    key={org?.id}
                    onClick={changeOrg(org)}
                    className="whitespace-nowrap truncate"
                  >
                    {org?.name}
                    {!!org?.users?.[0]?.role && (
                      <span className="text-customColor18">
                        {' '}
                        (
                        {org?.users?.[0]?.role === 'SUPERADMIN'
                          ? 'Super-Admin'
                          : org?.users?.[0]?.role === 'ADMIN'
                          ? 'Admin'
                          : 'User'}
                        )
                      </span>
                    )}
                  </div>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
