'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import AuthenticationComponent from '@post0/frontend/components/settings/authentication.component';
import EmailNotificationsComponent from '@post0/frontend/components/settings/email-notifications.component';
import ShortlinkPreferenceComponent from '@post0/frontend/components/settings/shortlink-preference.component';
import { LanguageSettings } from '@post0/frontend/components/layout/language.component';
import DeleteAccountComponent from '@post0/frontend/components/settings/delete-account.component';

const MetricComponent = dynamic(
  () => import('@post0/frontend/components/settings/metric.component'),
  {
    ssr: false,
  }
);

export const GlobalSettings = () => {
  return (
    <div className="flex flex-col gap-[28px]">
      <AuthenticationComponent />
      <MetricComponent />
      <LanguageSettings />
      <EmailNotificationsComponent />
      <ShortlinkPreferenceComponent />
      <DeleteAccountComponent />
    </div>
  );
};
