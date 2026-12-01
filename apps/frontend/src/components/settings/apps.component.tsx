'use client';

import { FC } from 'react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { ApprovedAppsComponent } from '@post0/frontend/components/approved-apps/approved-apps.component';

export const AppsComponent: FC = () => {
  const t = useT();

  return (
    <div className="flex flex-col gap-[20px]">
      <h3 className="text-[20px]">{t('approved_apps', 'Approved Apps')}</h3>
      <ApprovedAppsComponent />
    </div>
  );
};
