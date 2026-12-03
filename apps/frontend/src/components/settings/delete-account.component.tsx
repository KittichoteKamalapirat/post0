'use client';

import React, { FC, useCallback, useState } from 'react';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import { useVariables } from '@post0/react/helpers/variable.context';
import { setCookie } from '@post0/frontend/components/layout/layout.context';
import { useToaster } from '@post0/react/toaster/toaster';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { TrashIcon } from '@post0/frontend/components/ui/icons';
import {
  SettingsRow,
  SettingsSection,
} from '@post0/frontend/components/design/primitives';

interface DeleteAccountInfo {
  hasSubscription: boolean;
  hasAdditionalMembers: boolean;
}

export const useDeleteAccountInfo = () => {
  const fetch = useFetch();

  const load = useCallback(async () => {
    return (await fetch('/user/delete-account-info')).json();
  }, []);

  return useSWR<DeleteAccountInfo>('delete-account-info', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
  });
};

const DeleteAccountComponent: FC<{ isLink?: boolean }> = ({ isLink }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { isSecured } = useVariables();
  const [loading, setLoading] = useState(false);
  const { mutate } = useDeleteAccountInfo();

  const deleteAccount = useCallback(async () => {
    const info = await mutate();
    const message =
      info?.hasSubscription && info?.hasAdditionalMembers
        ? t(
            'delete_account_confirm_subscription_members',
            'Your account, organizations, channels and posts will be deleted, your subscription will be cancelled and the additional team members will be removed from your organization. This action cannot be undone, are you sure?'
          )
        : info?.hasSubscription
        ? t(
            'delete_account_confirm_subscription',
            'Your account, organizations, channels and posts will be deleted and your subscription will be cancelled. This action cannot be undone, are you sure?'
          )
        : info?.hasAdditionalMembers
        ? t(
            'delete_account_confirm_members',
            'Your account, organizations, channels and posts will be deleted and the additional team members will be removed from your organization. This action cannot be undone, are you sure?'
          )
        : t(
            'delete_account_confirm',
            'Your account, organizations, channels and posts will be deleted. This action cannot be undone, are you sure?'
          );

    if (
      !(await deleteDialog(
        message,
        t('yes_delete_my_account', 'Yes, delete my account')
      ))
    ) {
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/user/delete-account', {
        method: 'POST',
      });

      if (response.status !== 200 && response.status !== 201) {
        const { message } = await response.json().catch(() => ({
          message: '',
        }));
        toaster.show(
          message ||
            t('could_not_delete_account', 'Could not delete your account'),
          'warning'
        );
        return;
      }

      if (!isSecured) {
        setCookie('auth', '', -10);
      }
      window.location.href = '/';
    } finally {
      setLoading(false);
    }
  }, [isSecured]);

  const loadingOverlay = loading && (
    <div className="text-textColor fixed start-0 top-0 bg-primary/80 z-[500] w-full h-full animate-fade flex flex-col items-center justify-center gap-[24px]">
      <div className="w-[48px] h-[48px] border-[3px] border-forth border-t-transparent rounded-full animate-spin" />
      <div className="text-[20px] font-semibold">
        {t('deleting_your_account', 'Deleting your account...')}
      </div>
      <div className="text-[14px] text-textItemBlur">
        {t(
          'deleting_your_account_description',
          'We are removing your channels and posts, this can take a while. Please don’t close this window.'
        )}
      </div>
    </div>
  );

  if (isLink) {
    return (
      <>
        {loadingOverlay}
        <div
          className="cursor-pointer flex items-center gap-[8px] text-red-400 hover:text-red-500 text-[14px]"
          onClick={deleteAccount}
        >
          <TrashIcon size={16} />
          <div>{t('delete_account', 'Delete Account')}</div>
        </div>
      </>
    );
  }

  return (
    <SettingsSection title={t('delete_account', 'Delete Account')}>
      {loadingOverlay}
      <SettingsRow
        label={t('delete_your_account', 'Delete your account')}
        description={t(
          'delete_account_description',
          'Your account, organizations and channels will be deleted permanently'
        )}
      >
        <button
          type="button"
          disabled={loading}
          onClick={deleteAccount}
          className="shrink-0 h-[34px] px-[14px] rounded-full border border-post0-line bg-white text-[13px] font-[600] text-post0-accent hover:bg-post0-hover disabled:opacity-50 outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
        >
          {t('delete_account', 'Delete Account')}
        </button>
      </SettingsRow>
    </SettingsSection>
  );
};

export default DeleteAccountComponent;
