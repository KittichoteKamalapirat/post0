'use client';

import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import useSWR from 'swr';
import { useState } from 'react';
import clsx from 'clsx';
import ImageWithFallback from '@post0/react/helpers/image.with.fallback';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { PlugsContext } from '@post0/frontend/components/plugs/plugs.context';
import { Plug } from '@post0/frontend/components/plugs/plug';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { SettingsHeader } from '@post0/frontend/components/design/primitives';
import type { PlugInterface } from './plugs.context';

type Channel = {
  id: string;
  identifier: string;
  picture: string;
  name: string;
  disabled?: boolean;
  refreshNeeded?: boolean;
  inBetweenSteps?: boolean;
};

type Actions = Omit<PlugInterface, 'providerId'>;

export function eligibleChannels(channels: Channel[], providers: Actions[]) {
  return channels.flatMap((channel) => {
    if (channel.disabled || channel.refreshNeeded || channel.inBetweenSteps)
      return [];
    const provider = providers.find(
      (item) => item.identifier === channel.identifier
    );
    return provider?.plugs.length ? [{ ...channel, provider }] : [];
  });
}

export function useEngagementChannels(orgId?: string) {
  const fetch = useFetch();
  const { data } = useSWR(
    orgId ? ['engagement-channels', orgId] : null,
    async () => {
      const [channels, providers] = await Promise.all([
        fetch('/integrations/list'),
        fetch('/integrations/plug/list'),
      ]);
      if (!channels.ok || !providers.ok)
        throw new Error('Could not load channel actions');
      return eligibleChannels(
        (await channels.json()).integrations,
        (await providers.json()).plugs
      );
    }
  );
  return data ?? [];
}

export const Plugs = ({
  channels,
}: {
  channels: ReturnType<typeof eligibleChannels>;
}) => {
  const t = useT();
  const [selected, setSelected] = useState<string>();
  const currentIntegration =
    channels.find((channel) => channel.id === selected) ?? channels[0];
  if (!currentIntegration) return null;
  const currentIntegrationPlug = {
    ...currentIntegration.provider,
    providerId: currentIntegration.id,
  };
  const fadeClass = (channel: Channel) =>
    currentIntegration.id !== channel.id &&
    'opacity-40 group-hover/plug:opacity-100';

  return (
    <div className="flex flex-col gap-[20px]">
      <SettingsHeader
        title={t('plugs', 'Auto-engagement')}
        description={t(
          'plugs_description',
          'Choose a channel to automatically reply to or repost your own posts when they reach a like count you set.'
        )}
      />
      <div className="flex flex-wrap gap-[8px]">
        {channels.map((integration) => (
          <button
            type="button"
            key={integration.id}
            aria-pressed={currentIntegration.id === integration.id}
            onClick={() => setSelected(integration.id)}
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
                tileClassName="border border-fifth"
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
          </button>
        ))}
      </div>
      <PlugsContext.Provider value={currentIntegrationPlug}>
        <Plug key={currentIntegration.id} />
      </PlugsContext.Provider>
    </div>
  );
};
