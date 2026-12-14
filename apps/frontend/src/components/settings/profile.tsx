'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import AuthenticationComponent from '@post0/frontend/components/settings/authentication.component';
import EmailNotificationsComponent from '@post0/frontend/components/settings/email-notifications.component';
import { useUser } from '../layout/user.context';
import { LanguageSettings } from '@post0/frontend/components/layout/language.component';
import DeleteAccountComponent from '@post0/frontend/components/settings/delete-account.component';

const MetricComponent = dynamic(
  () => import('@post0/frontend/components/settings/metric.component'),
  {
    ssr: false,
  }
);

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
      <DeleteAccountComponent />
    </div>
  );
};
