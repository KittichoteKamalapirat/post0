'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import AuthenticationComponent from '@post0/frontend/components/settings/authentication.component';
import EmailNotificationsComponent from '@post0/frontend/components/settings/email-notifications.component';
import { useUser } from '../layout/user.context';
import { LanguageSettings } from '@post0/frontend/components/layout/language.component';
import DeleteAccountComponent from '@post0/frontend/components/settings/delete-account.component';
import { useLogout } from '@post0/frontend/components/layout/logout.component';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  RowButton,
  SettingsRow,
  SettingsSection,
} from '@post0/frontend/components/design/primitives';

const MetricComponent = dynamic(
  () => import('@post0/frontend/components/settings/metric.component'),
  {
    ssr: false,
  }
);

// The same Log out the account menu has, at the end of the page, where the
// iPhone app's Settings ends with it too.
const LogoutSection = () => {
  const t = useT();
  const logout = useLogout();
  return (
    <SettingsSection title={t('logout', 'Log out')}>
      <SettingsRow
        label={t('logout_of_your_account', 'Log out of your account')}
        description={t(
          'logout_description',
          'You can log back in with the same email, Google or Apple account'
        )}
      >
        <RowButton onClick={logout}>{t('logout', 'Log out')}</RowButton>
      </SettingsRow>
    </SettingsSection>
  );
};

export const Profile = () => {
  const user = useUser();
  return (
    <div className="flex flex-col gap-[28px] w-full max-w-[720px] pt-[4px] pb-[40px]">
      <div className="flex flex-col min-w-0">
        {user?.name && <strong className="truncate">{user.name}</strong>}
        <span className="truncate text-post0-muted">{user?.email}</span>
      </div>
      <AuthenticationComponent />
      <MetricComponent />
      <LanguageSettings />
      <EmailNotificationsComponent />
      <LogoutSection />
      <DeleteAccountComponent />
    </div>
  );
};
