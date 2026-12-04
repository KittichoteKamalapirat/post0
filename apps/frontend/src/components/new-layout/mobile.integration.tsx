'use client';

import 'reflect-metadata';
import { FC, useCallback, useEffect, useState } from 'react';
import { AddProviderComponent } from '@post0/frontend/components/launches/add.provider.component';
import { Providers } from '@post0/frontend/components/new-launch/providers/show.all.providers';
import { getProviderSettingsMeta } from '@post0/frontend/components/new-launch/providers/high.order.provider';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';

// The connect-a-channel screen the mobile apps open in a web view: the same
// platform cards as the Channels page, under a heading.
export const MobileIntegration: FC = () => {
  const [integrations, setIntegrations] = useState(null as any);
  const fetch = useFetch();
  const t = useT();

  const loadIntegrations = useCallback(async () => {
    setIntegrations(await (await fetch('/integrations')).json());
  }, []);

  useEffect(() => {
    loadIntegrations();
  }, []);

  if (!integrations) {
    return null;
  }

  return (
    <div className="mx-auto w-full max-w-[1000px] flex flex-col gap-[20px] px-[16px] py-[24px] text-post0-ink">
      <div className="flex flex-col gap-[4px]">
        <h1 className="text-[24px] leading-[1.2] font-[700] tracking-[-0.025em]">
          {t('connect_a_channel', 'Connect a channel')}
        </h1>
        <p className="text-[14px] text-post0-muted">
          {t(
            'add_channel_note',
            'Takes about a minute. You sign in on the platform.'
          )}
        </p>
      </div>
      <AddProviderComponent
        cards
        isMobile={true}
        about={(identifier) =>
          getProviderSettingsMeta(
            Providers.find((p) => p.identifier === identifier)?.component
          )?.about
        }
        invite={false}
        update={() => {}}
        {...integrations}
      />
    </div>
  );
};
