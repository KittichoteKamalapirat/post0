'use client';

import useSWR from 'swr';
import { useCallback, useMemo, useState } from 'react';
import { orderBy } from 'lodash';
import clsx from 'clsx';
import ImageWithFallback from '@post0/react/helpers/image.with.fallback';
import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import { channelDimClass } from '@post0/frontend/components/design/primitives';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { RenderAnalytics } from '@post0/frontend/components/platform-analytics/render.analytics';
import { Select } from '@post0/react/form/select';
import { useRouter } from 'next/navigation';
import { useToaster } from '@post0/react/toaster/toaster';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useVariables } from '@post0/react/helpers/variable.context';
import useCookie from 'react-use-cookie';
import { LoadingComponent } from '@post0/frontend/components/layout/loading';
const allowedIntegrations = [
  'facebook',
  'instagram',
  'instagram-standalone',
  'linkedin-page',
  'tiktok',
  'tiktok-business',
  'youtube',
  'gmb',
  'pinterest',
  'threads',
  'x',
];
export const PlatformAnalytics = () => {
  const fetch = useFetch();
  const t = useT();
  const router = useRouter();
  const { disableXAnalytics } = useVariables();

  const [current, setCurrent] = useState(0);
  const [key, setKey] = useState(7);
  const [refresh, setRefresh] = useState(false);
  const [collapseMenu, setCollapseMenu] = useCookie('collapseMenu', '0');
  const toaster = useToaster();
  const load = useCallback(async () => {
    const int = (
      await (await fetch('/integrations/list')).json()
    ).integrations.filter((f: any) => {
      if (f.identifier === 'x' && disableXAnalytics) {
        return false;
      }
      return true;
    });
    return int.filter((f: any) => allowedIntegrations.includes(f.identifier));
  }, []);
  const { data, isLoading } = useSWR('analytics-list', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    fallbackData: [],
  });
  const sortedIntegrations = useMemo(() => {
    return orderBy(
      data,
      ['type', 'disabled', 'identifier'],
      ['desc', 'asc', 'asc']
    );
  }, [data]);
  const currentIntegration = useMemo(() => {
    return sortedIntegrations[current];
  }, [current, sortedIntegrations]);
  const options = useMemo(() => {
    if (!currentIntegration) {
      return [];
    }
    const arr = [];
    if (
      [
        'facebook',
        'instagram',
        'instagram-standalone',
        'linkedin-page',
        'pinterest',
        'youtube',
        'threads',
        'gmb',
        'x',
        'tiktok',
        'tiktok-business',
      ].indexOf(currentIntegration.identifier) !== -1
    ) {
      arr.push({
        key: 7,
        value: t('7_days', '7 Days'),
      });
    }
    if (
      [
        'facebook',
        'instagram',
        'instagram-standalone',
        'linkedin-page',
        'pinterest',
        'youtube',
        'threads',
        'gmb',
        'x',
        'tiktok',
        'tiktok-business',
      ].indexOf(currentIntegration.identifier) !== -1
    ) {
      arr.push({
        key: 30,
        value: t('30_days', '30 Days'),
      });
    }
    if (
      ['facebook', 'linkedin-page', 'pinterest', 'youtube', 'x', 'gmb'].indexOf(
        currentIntegration.identifier
      ) !== -1
    ) {
      arr.push({
        key: 90,
        value: t('90_days', '90 Days'),
      });
    }
    return arr;
  }, [currentIntegration]);
  const keys = useMemo(() => {
    if (!currentIntegration) {
      return 7;
    }
    if (options.find((p) => p.key === key)) {
      return key;
    }
    return options[0]?.key;
  }, [key, currentIntegration]);

  if (isLoading) {
    return (
      <div className="bg-newBgColorInner p-[20px] flex flex-1 flex-col gap-[15px] transition-all items-center justify-center">
        <LoadingComponent />
      </div>
    );
  }

  if (!sortedIntegrations.length && !isLoading) {
    return (
      <div className="bg-newBgColorInner p-[20px] flex flex-col gap-[12px] flex-1 justify-center items-center text-center text-post0-ink">
        <div className="w-[56px] h-[56px] rounded-full bg-post0-fill flex items-center justify-center">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 3v18h18" />
            <path d="m7 15 4-4 3 3 5-6" />
          </svg>
        </div>
        <h2 className="text-[22px] leading-[28px] font-[600] tracking-[-0.01em]">
          {t('no_analytics_yet', 'No analytics yet')}
        </h2>
        <p className="text-[14px] leading-[20px] text-post0-muted max-w-[320px]">
          {t(
            'connect_channel_to_see_analytics',
            'Connect a channel to see views, likes and followers for your posts.'
          )}
        </p>
        <button
          type="button"
          onClick={() => router.push('/channels')}
          className="mt-[8px] h-[44px] px-[24px] rounded-full bg-post0-ink text-white text-[15px] font-[600] hover:opacity-90 transition-opacity"
        >
          {t('add_channel', 'Add channel')}
        </button>
      </div>
    );
  }
  return (
    <>
      <div
        className={clsx(
          'bg-newBgColorInner p-[20px] flex flex-col gap-[15px] transition-all mobile:w-full mobile:!bg-transparent mobile:!border-0 mobile:!rounded-none mobile:!p-0',
          collapseMenu === '1' ? 'group sidebar w-[100px]' : 'w-[260px]'
        )}
      >
        <div className="flex gap-[12px] flex-col">
          <div className="flex items-center mobile:hidden">
            <h2 className="group-[.sidebar]:hidden flex-1 text-[20px] font-[500]">
              {t('channels')}
            </h2>
            <div
              onClick={() => setCollapseMenu(collapseMenu === '1' ? '0' : '1')}
              className="group-[.sidebar]:rotate-[180deg] group-[.sidebar]:mx-auto text-btnText bg-btnSimple rounded-[6px] w-[24px] h-[24px] flex items-center justify-center cursor-pointer select-none"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="7"
                height="13"
                viewBox="0 0 7 13"
                fill="none"
              >
                <path
                  d="M6 11.5L1 6.5L6 1.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
          <div className="flex gap-[4px] flex-col mobile:flex-row mobile:gap-[6px] mobile:overflow-x-auto mobile:-mx-[12px] mobile:px-[16px] mobile:py-[6px] mobile:[scrollbar-width:none] mobile:[&::-webkit-scrollbar]:hidden">
            {sortedIntegrations.map((integration, index) => {
              const selected = currentIntegration.id === integration.id;
              return (
                <button
                  key={integration.id}
                  type="button"
                  aria-current={selected}
                  aria-label={integration.name}
                  onClick={() => {
                    if (integration.refreshNeeded) {
                      toaster.show(
                        t(
                          'refresh_integration_from_calendar',
                          'Please refresh the integration from the calendar'
                        ),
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
                    'relative flex gap-[12px] items-center text-start rounded-[12px] ps-[12px] pe-[8px] py-[8px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-post0-ink mobile:shrink-0 mobile:p-[4px] group-[.sidebar]:justify-center group-[.sidebar]:px-[8px]',
                    selected
                      ? 'bg-post0-fill mobile:bg-transparent'
                      : 'cursor-pointer hover:bg-post0-hover'
                  )}
                >
                  {/* the selected channel: a bar on desktop, a ring on phones */}
                  {selected && (
                    <span className="absolute start-0 top-[10px] bottom-[10px] w-[3px] rounded-full bg-post0-ink mobile:hidden" />
                  )}
                  <div
                    className={clsx(
                      'relative rounded-[8px] flex justify-center items-center',
                      selected &&
                        'mobile:ring-2 mobile:ring-post0-ink mobile:ring-offset-2 mobile:ring-offset-post0-canvas'
                    )}
                  >
                    {(integration.inBetweenSteps ||
                      integration.refreshNeeded) && (
                      <div className="bg-red-500 text-white w-[15px] h-[15px] rounded-full -start-[4px] -top-[4px] absolute z-20 text-[10px] flex justify-center items-center">
                        !
                      </div>
                    )}
                    {/* the fade sits on the avatar and name only: the platform
                        icon keeps its brand colours */}
                    <ImageWithFallback
                      fallbackSrc={`/icons/platforms/${integration.identifier}.png`}
                      src={integration.picture}
                      className={clsx(
                        'rounded-[8px] transition-opacity',
                        channelDimClass(integration)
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
                      'flex-1 min-w-0 overflow-hidden group-[.sidebar]:hidden mobile:hidden transition-opacity',
                      channelDimClass(integration)
                    )}
                  >
                    <div
                      className={clsx(
                        'whitespace-nowrap text-ellipsis overflow-hidden text-[14px]',
                        selected
                          ? 'font-[600] text-post0-ink'
                          : 'text-post0-muted'
                      )}
                    >
                      {integration.name}
                    </div>
                    {integration.identifier === 'tiktok' &&
                      !!integration.display && (
                        <div className="text-[12px] text-post0-muted whitespace-nowrap text-ellipsis overflow-hidden">
                          @{integration.display}
                        </div>
                      )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="bg-newBgColorInner flex-1 flex-col flex p-[20px] mobile:p-[12px] gap-[12px]">
        {!!currentIntegration && (
          <div className="flex items-center gap-[10px]">
            <ImageWithFallback
              fallbackSrc={`/icons/platforms/${currentIntegration.identifier}.png`}
              src={currentIntegration.picture}
              className="rounded-[8px]"
              alt={currentIntegration.identifier}
              width={36}
              height={36}
            />
            <div className="flex flex-col min-w-0">
              <div className="text-[18px] font-[500] leading-[1.2] whitespace-nowrap text-ellipsis overflow-hidden">
                {currentIntegration.name}
              </div>
              {currentIntegration.identifier === 'tiktok' &&
                !!currentIntegration.display && (
                  <div className="text-[13px] text-textColor/60 leading-[1.2]">
                    @{currentIntegration.display}
                  </div>
                )}
            </div>
          </div>
        )}
        {!!options.length && (
          <div className="flex-1 flex flex-col gap-[14px]">
            <div className="max-w-[200px]">
              <Select
                label=""
                name="date"
                disableForm={true}
                hideErrors={true}
                onChange={(e) => setKey(+e.target.value)}
              >
                {options.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.value}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex-1">
              {!!keys && !!currentIntegration && !refresh && (
                <RenderAnalytics integration={currentIntegration} date={keys} />
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
};
