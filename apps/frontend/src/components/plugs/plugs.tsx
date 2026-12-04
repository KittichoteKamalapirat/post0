'use client';

import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import useSWR from 'swr';
import { useCallback, useMemo, useState } from 'react';
import { capitalize, orderBy } from 'lodash';
import clsx from 'clsx';
import ImageWithFallback from '@post0/react/helpers/image.with.fallback';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { Button } from '@post0/react/form/button';
import { useRouter } from 'next/navigation';
import { useToaster } from '@post0/react/toaster/toaster';
import { PlugsContext } from '@post0/frontend/components/plugs/plugs.context';
import { Plug } from '@post0/frontend/components/plugs/plug';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { LoadingComponent } from '@post0/frontend/components/layout/loading';
import {
  SettingsEmpty,
  SettingsHeader,
} from '@post0/frontend/components/design/primitives';
import { useCalendarLabel } from '@post0/frontend/components/layout/top.menu';
export const Plugs = () => {
  const fetch = useFetch();
  const router = useRouter();
  const [current, setCurrent] = useState(0);
  const [refresh, setRefresh] = useState(false);
  const toaster = useToaster();
  const load = useCallback(async () => {
    return (await (await fetch('/integrations/list')).json()).integrations;
  }, []);
  const load2 = useCallback(async (path: string) => {
    return await (await fetch(path)).json();
  }, []);
  const { data: plugList, isLoading: plugLoading } = useSWR(
    '/integrations/plug/list',
    load2,
    {
      fallbackData: [],
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      revalidateIfStale: false,
      revalidateOnMount: true,
      refreshWhenHidden: false,
      refreshWhenOffline: false,
    }
  );
  const { data, isLoading } = useSWR('analytics-list', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    fallbackData: [],
  });

  const t = useT();
  const calendarLabel = useCalendarLabel();

  const sortedIntegrations = useMemo(() => {
    return orderBy(
      data.filter((integration: any) =>
        plugList?.plugs?.some(
          (f: any) => f.identifier === integration.identifier
        )
      ),
      // data.filter((integration) => !integration.disabled),
      ['type', 'disabled', 'identifier'],
      ['desc', 'asc', 'asc']
    );
  }, [data, plugList]);
  const currentIntegration = useMemo(() => {
    return sortedIntegrations[current];
  }, [current, sortedIntegrations]);
  const fadeClass = (integration: (typeof sortedIntegrations)[number]) =>
    currentIntegration.id !== integration.id
      ? 'opacity-40 group-hover/plug:opacity-100'
      : integration.disabled && 'opacity-50';
  const currentIntegrationPlug = useMemo(() => {
    const plug = plugList?.plugs?.find(
      (f: any) => f?.identifier === currentIntegration?.identifier
    );
    if (!plug) {
      return null;
    }
    return {
      providerId: currentIntegration.id,
      ...plug,
    };
  }, [currentIntegration, plugList]);

  if (isLoading || plugLoading) {
    return (
      <div className="flex flex-col items-center justify-center">
        <LoadingComponent />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[20px]">
      <SettingsHeader
        title={t('plugs', 'Plugs')}
        description={t(
          'plugs_description',
          'Plugs act on your published posts for you, such as reposting a post that gets a lot of likes.'
        )}
      />
      {!sortedIntegrations.length ? (
        <SettingsEmpty>
          <div className="flex flex-col gap-[16px] items-center">
            <div className="flex flex-col gap-[4px]">
              <div className="font-[500] text-post0-ink">
                {t('there_are_no_plugs_yet', 'No plugs for your channels yet')}
              </div>
              <div>
                {t(
                  'plugs_channels_needed',
                  'Plugs work with X, LinkedIn Page, Threads and Bluesky channels.'
                )}
              </div>
            </div>
            <Button
              onClick={() => router.push('/launches')}
              className="font-[600]"
            >
              {t(
                'go_to_calendar_to_add_channels',
                'Go to {{page}} to add channels',
                { page: calendarLabel }
              )}
            </Button>
          </div>
        </SettingsEmpty>
      ) : (
        <>
          <div className="flex flex-wrap gap-[8px]">
            {sortedIntegrations.map((integration, index) => (
              <div
                key={integration.id}
                onClick={() => {
                  if (integration.refreshNeeded) {
                    toaster.show(
                      'Please refresh the integration from the calendar',
                      'warning'
                    );
                    return;
                  }
                  setRefresh(true);
                  setTimeout(() => {
                    setRefresh(false);
                  }, 10);
                  setCurrent(index);
                }}
                className={clsx(
                  'group/plug flex gap-[16px] items-center px-[12px] py-[8px] rounded-[8px] hover:bg-post0-hover cursor-pointer',
                  currentIntegration.id === integration.id && 'bg-post0-fill'
                )}
              >
                <div
                  className={clsx(
                    'relative rounded-full flex justify-center items-center'
                  )}
                >
                  {(integration.inBetweenSteps ||
                    integration.refreshNeeded) && (
                    <div className="absolute start-0 top-0 w-[36px] h-[36px] cursor-pointer">
                      <div className="bg-red-500 w-[15px] h-[15px] rounded-full start-0 -top-[5px] absolute z-[200] text-[10px] flex justify-center items-center">
                        !
                      </div>
                      <div className="bg-primary/60 w-[44px] h-[44px] start-0 top-0 absolute rounded-full z-[199]" />
                    </div>
                  )}
                  {/* the fade sits on the avatar and name only: the platform
                      icon keeps its brand colours */}
                  <ImageWithFallback
                    fallbackSrc={`/icons/platforms/${integration.identifier}.png`}
                    src={integration.picture}
                    className={clsx(
                      'rounded-[8px] transition-opacity',
                      fadeClass(integration)
                    )}
                    alt={integration.identifier}
                    width={44}
                    height={44}
                  />
                  <PlatformIcon
                    identifier={integration.identifier}
                    size={20}
                    className="absolute z-10 -bottom-[4px] -end-[8px]"
                    tileClassName="rounded-[8px] border border-fifth"
                  />
                </div>
                <div
                  className={clsx(
                    'max-w-[160px] whitespace-nowrap text-ellipsis overflow-hidden transition-opacity',
                    fadeClass(integration)
                  )}
                >
                  {integration.name}
                </div>
              </div>
            ))}
          </div>
          <PlugsContext.Provider value={currentIntegrationPlug}>
            <Plug />
          </PlugsContext.Provider>
        </>
      )}
    </div>
  );
};
