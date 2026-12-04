'use client';

import { FC } from 'react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { ApprovedAppsComponent } from '@post0/frontend/components/approved-apps/approved-apps.component';
import { SettingsHeader } from '@post0/frontend/components/design/primitives';

export const AppsComponent: FC = () => {
  const t = useT();

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('apps', 'Apps')}
        description={t(
          'apps_you_have_authorized',
          'Applications you have authorized to access your Post0 account.'
        )}
      />
      <ApprovedAppsComponent />
    </div>
  );
};
