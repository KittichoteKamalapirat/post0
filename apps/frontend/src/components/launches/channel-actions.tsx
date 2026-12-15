'use client';

import { useCallback } from 'react';
import { useToaster } from '@post0/react/toaster/toaster';
import { useSWRConfig } from 'swr';
import { useRouter } from 'next/navigation';
import type { Integration } from '@prisma/client';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useModals } from '../layout/new-modal';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { CustomVariables } from './add.provider.component';
import { Menu } from './menu/menu';
import { useCalendar, type Integrations } from './calendar.context';

// reconnects a channel whose token stopped working
export const useRefreshChannel = () => {
  const fetch = useFetch();
  const modal = useModals();
  const toast = useToaster();
  const router = useRouter();
  const t = useT();
  return useCallback(
    (
        integration: Integration & {
          identifier: string;
          isCustomFields?: boolean;
          customFields?: any[];
        }
      ) =>
      async () => {
        // Custom-fields providers (Bluesky, etc.) have no OAuth URL to redirect
        // to: reconnect by re-entering the credentials, like the menu does.
        if (integration.isCustomFields) {
          modal.openModal({
            title: t('custom_url', 'Custom URL'),
            withCloseButton: false,
            classNames: {
              modal: 'md',
            },
            children: (
              <CustomVariables
                identifier={integration.identifier}
                gotoUrl={(url: string) => router.push(url)}
                variables={integration.customFields || []}
              />
            ),
          });
          return;
        }

        try {
          const response = await fetch(
            `/integrations/social/${
              integration.identifier
            }?refresh=${encodeURIComponent(integration.internalId)}`,
            { method: 'GET' }
          );
          const { url } = await response.json();
          if (!response.ok || !url) throw new Error('Missing connection URL');
          window.location.href = url;
        } catch {
          toast.show('Could not start reconnection. Try again.', 'warning');
        }
      },
    []
  );
};

export function ChannelActions({
  channel,
  onDialog,
}: {
  channel: Integrations;
  onDialog?: () => void;
}) {
  const reconnect = useRefreshChannel();
  const { mutate } = useSWRConfig();
  const { setSelectedChannels, reloadCalendarView } = useCalendar();
  const reload = () => mutate('/integrations/list');
  return (
    <Menu
      compact
      onDialog={onDialog}
      id={channel.id}
      canDisable={false}
      canEnable={false}
      canChangeNickName={false}
      canChangeProfilePicture={false}
      refreshChannel={reconnect}
      mutate={reload}
      onChange={() => {
        setSelectedChannels(null);
        void reload();
        void mutate(
          (key) =>
            Array.isArray(key) && key[0] === '/integrations/channel-groups'
        );
        reloadCalendarView();
      }}
    />
  );
}
