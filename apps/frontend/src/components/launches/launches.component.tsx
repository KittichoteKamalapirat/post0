'use client';

import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import {
  AddProviderButton,
  CustomVariables,
} from '@post0/frontend/components/launches/add.provider.component';
import { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { GroupedChannels } from './channel-groups';
import { orderBy } from 'lodash';
import {
  type Integrations,
  CalendarWeekProvider,
  useCalendar,
} from '@post0/frontend/components/launches/calendar.context';
import { CalendarLists, CalendarNav } from '@post0/frontend/components/launches/calendar.nav';
import { Filters } from '@post0/frontend/components/launches/filters';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import clsx from 'clsx';
import { useUser } from '../layout/user.context';

import { useRouter, useSearchParams } from 'next/navigation';
import { Integration } from '@prisma/client';
import ImageWithFallback from '@post0/react/helpers/image.with.fallback';
import { useToaster } from '@post0/react/toaster/toaster';
import { useFireEvents } from '@post0/helpers/utils/use.fire.events';
import { Calendar, CalendarEmpty } from './calendar';
import { Skeleton } from '@post0/frontend/components/design/primitives';
import { PlusIcon } from '@post0/frontend/components/ui/icons';
import { useDrag, useDrop } from 'react-dnd';
import { DNDProvider } from '@post0/frontend/components/launches/helpers/dnd.provider';
import { HeaderNewPost } from '@post0/frontend/components/launches/new.post';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useChannelOrder } from './helpers/use.channel.order';
import { useIntegrationList } from '@post0/frontend/components/launches/helpers/use.integration.list';
import { Onboarding } from '@post0/frontend/components/onboarding/onboarding';
import { TikTokProfilePopover } from './tiktok-profile-popover';
import { ChannelsAfterPayment } from '@post0/frontend/components/layout/check.payment';
import { HubspotInstalled } from '@post0/frontend/components/launches/hubspot.installed';
import { useModals } from '@post0/frontend/components/layout/new-modal';
export const SVGLine = () => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="5"
      height="52"
      viewBox="0 0 5 52"
      fill="none"
      className="rtl:rotate-180"
    >
      <path
        d="M0.5 4C0.5 1.79086 2.29086 0 4.5 0V52C2.29086 52 0.5 50.2091 0.5 48V4Z"
        fill="var(--post0-ink)"
      />
    </svg>
  );
};
const MenuGroupComponent: FC<{
  channelOrder: ReturnType<typeof useChannelOrder>;
  group: { id: string; values: Integrations[] };
}> = (props) => {
  const { group } = props;
  const t = useT();
  const toaster = useToaster();
  const user = useUser();
  const orderKey = JSON.stringify([
    'channel-order',
    user?.id,
    user?.orgId,
    group.id,
  ]);
  const [cached, setCached] = useState<string[]>(() => {
    try {
      const ids = JSON.parse(localStorage.getItem(orderKey) || '[]');
      return Array.isArray(ids) ? ids : [];
    } catch {
      return [];
    }
  });
  const [pending, setPending] = useState<string[]>();
  const [announcement, announce] = useState('');
  const order =
    pending ||
    (props.channelOrder.ids?.length ? props.channelOrder.ids : cached);
  const ranks = new Map(order.map((id, index) => [id, index]));
  const rows = [...group.values].sort(
    (a, b) =>
      (ranks.get(a.id) ?? order.length) - (ranks.get(b.id) ?? order.length)
  );
  const move = (id: string, target: number) => {
    const ids = rows.map((row) => row.id);
    const from = ids.indexOf(id);
    if (from < 0 || target < 0 || target >= ids.length || from === target)
      return;
    ids.splice(from, 1);
    ids.splice(target, 0, id);
    setPending(ids);
    announce(rows[from].name + ' · ' + (target + 1) + ' / ' + ids.length);
    props.channelOrder
      .save(ids)
      .then(() => {
        setCached(ids);
        try {
          localStorage.setItem(orderKey, JSON.stringify(ids));
        } catch {
          // The server already saved the order. Browser storage is optional.
        }
      })
      .catch(() => {
        toaster.show(
          t('order_not_saved', 'Channel order could not be saved.'),
          'warning'
        );
      })
      .finally(() => {
        setPending((current) => (current === ids ? undefined : current));
      });
  };
  return (
    <div className="flex flex-col gap-[2px]">
      <span className="sr-only" role="status">
        {announcement}
      </span>
      {rows.map((integration, index) => (
        <MenuComponent
          key={integration.id}
          index={index}
          move={move}
          groupId={group.id}
          integration={integration}
        />
      ))}
    </div>
  );
};
export const MenuComponent: FC<
  {
    index: number;
    groupId: string;
    move: (id: string, index: number) => void;
    integration: Integrations;
  }
> = (props) => {
  const { integration } = props;
  const t = useT();
  const { selectedChannels, setSelectedChannels } =
    useCalendar();
  const { index, groupId, move } = props;
  const [, drag, dragPreview] = useDrag(() => ({
    type: 'menu',
    item: { id: integration.id, groupId, index },
  }), [integration.id, groupId, index]);
  const [{ edge }, dropRow] = useDrop(() => ({
    accept: 'menu',
    canDrop: (item: { id: string; groupId: string; index: number }) =>
      item.groupId === groupId && item.id !== integration.id,
    drop: (item) => {
      move(item.id, index);
      return {};
    },
    collect: (monitor) => ({
      edge: monitor.isOver() && monitor.canDrop()
        ? monitor.getItem().index < index ? 'bottom' : 'top'
        : null,
    }),
  }), [groupId, integration.id, move, index]);
  const status = integration.refreshNeeded
    ? t('reconnect_in_channels', 'Reconnect this account in Channels.')
    : integration.inBetweenSteps
    ? t('finish_in_channels', 'Finish setting up this account in Channels.')
    : undefined;
  const active =
    selectedChannels?.length === 1 && selectedChannels[0] === integration.id;
  // a channel row filters the calendar to that channel, again to show all
  const choose = () => setSelectedChannels(active ? null : [integration.id]);

  const handle = integration.display?.trim().replace(/^@+/, '');

  return (
    <div
      ref={(node) => { dropRow(dragPreview(node)); }}
      style={edge ? { boxShadow: 'inset 0 ' + (edge === 'top' ? 2 : -2) + 'px currentColor' } : undefined}
      className={clsx(
        'group/profile relative min-h-[60px] flex items-center gap-[10px] ps-[8px] pe-[6px] py-[5px] rounded-[8px] text-[14px] transition-colors',
        active ? 'bg-post0-fill-strong font-[600]' : 'hover:bg-post0-hover'
      )}
    >
      <div
        // @ts-ignore
        ref={drag}
        aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
        onClick={choose}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
            e.preventDefault();
            move(integration.id, index + (e.key === 'ArrowUp' ? -1 : 1));
            return;
          }
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            choose();
          }
        }}
        aria-pressed={active}
        data-tooltip-id={status ? 'tooltip' : undefined}
        data-tooltip-content={status}
        className={clsx(
          'flex-1 min-w-0 h-full flex items-center gap-[10px] cursor-grab active:cursor-grabbing rounded-[8px] outline-none focus-visible:ring-2 focus-visible:ring-post0-ink'
        )}
      >
        <span className="relative shrink-0 pointer-events-none">
          <ImageWithFallback
            fallbackSrc="/no-picture.jpg"
            src={integration.picture || '/no-picture.jpg'}
            className={clsx(
              'rounded-full w-[40px] h-[40px] object-cover',
              integration.disabled && 'opacity-50'
            )}
            alt={integration.name}
            width={40}
            height={40}
          />
          {status && (
            <span className="absolute -top-[3px] -end-[3px] w-[13px] h-[13px] rounded-full bg-post0-accent text-white text-[9px] font-[700] flex items-center justify-center">
              <span aria-hidden>!</span>
              <span className="sr-only">{status}</span>
            </span>
          )}
        </span>
        <span
          className={clsx(
            'flex-1 min-w-0 flex flex-col leading-[1.25]',
            integration.disabled && 'opacity-50'
          )}
        >
          <span className="truncate font-[600]" title={integration.name}>{integration.name}</span>
          {handle && (
            <span title={'@' + handle} className="truncate text-[12px] mt-[3px] font-[400] text-post0-muted">
              @{handle}
            </span>
          )}
        </span>
        <span className="pointer-events-none grid w-[32px] shrink-0 place-items-center">
          <PlatformIcon identifier={integration.identifier} size={29} />
        </span>
      </div>
      <div className={clsx(
        'absolute end-[42px] top-0 h-full flex items-center gap-[2px] opacity-0 pointer-events-none group-hover/profile:pointer-events-auto group-hover/profile:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100 [&_svg]:w-[18px] [&_svg]:h-[18px]',
        active ? 'bg-post0-fill-strong' : 'bg-post0-hover'
      )}>
        {integration.identifier === 'tiktok' && !integration.refreshNeeded && (
          <TikTokProfilePopover
            id={integration.id}
            name={integration.name}
            picture={integration.picture || '/no-picture.jpg'}
            username={integration.display}
          />
        )}
      </div>
    </div>
  );
};
// reconnects a channel whose token stopped working
export const useRefreshChannel = () => {
  const fetch = useFetch();
  const modal = useModals();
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

        const { url } = await (
          await fetch(
            `/integrations/social/${integration.identifier}?refresh=${integration.internalId}`,
            {
              method: 'GET',
            }
          )
        ).json();
        window.location.href = url;
      },
    []
  );
};

export const LaunchesComponent = () => {
  const channelOrder = useChannelOrder();
  const user = useUser();
  const search = useSearchParams();
  const toast = useToaster();
  const fireEvents = useFireEvents();
  const t = useT();
  const [reload, setReload] = useState(false);
  const { isLoading, data: integrations, mutate } = useIntegrationList();

  const sortedIntegrations = useMemo(() => {
    return orderBy(
      integrations,
      ['type', 'disabled', 'identifier'],
      ['desc', 'asc', 'asc']
    );
  }, [integrations]);
  const update = useCallback(async (shouldReload: boolean) => {
    if (shouldReload) {
      setReload(true);
    }
    await mutate();
    if (shouldReload) {
      setReload(false);
    }
  }, []);
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    if (search.get('msg')) {
      toast.show(search.get('msg')!, 'success');
      window?.opener?.postMessage(
        {
          msg: search.get('msg')!,
          success: false,
        },
        '*'
      );
    }
    if (search.get('added')) {
      fireEvents('channel_added');
      window?.opener?.postMessage(
        {
          msg: t('channel_added', 'Channel added'),
          success: true,
        },
        '*'
      );
    }
    if (window.opener) {
      window.close();
    }
  }, []);
  // the calendar's shape while the channels load, instead of a lone spinner
  if (isLoading || reload) {
    return (
      <div
        className="flex-1 min-w-0 flex flex-col gap-[20px] pt-[4px]"
        aria-busy="true"
      >
        <Skeleton className="h-[34px] w-[320px] max-w-full rounded-full" />
        <Skeleton className="h-[48px] w-[240px] max-w-full" />
        <div className="grid grid-cols-7 gap-[10px] mobile:hidden">
          {[0, 1, 2, 3, 4, 5, 6].map((column) => (
            <div key={column} className="flex flex-col gap-[16px]">
              <Skeleton className="h-[30px]" />
              <Skeleton className="aspect-[3/4] rounded-[14px]" />
              <Skeleton className="aspect-[3/4] rounded-[14px]" />
            </div>
          ))}
        </div>
        <div className="hidden mobile:flex flex-col gap-[10px]">
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-[72px] rounded-[12px]" />
          ))}
        </div>
      </div>
    );
  }

  // @ts-ignore
  return (
    <DNDProvider>
      <Onboarding />
      <ChannelsAfterPayment integrations={integrations} />
      <HubspotInstalled />
      <CalendarWeekProvider integrations={sortedIntegrations}>
        <CalendarNav>
          <GroupedChannels key={user?.orgId} rows={sortedIntegrations} renderRows={(id,values)=>(
            <MenuGroupComponent key={JSON.stringify([user?.id,user?.orgId,id])} channelOrder={channelOrder} group={{id,values}} />
          )}/>
        </CalendarNav>
        <div className="flex-1 min-w-0 flex flex-col gap-[20px] pt-[4px] mobile:min-h-[600px]">
          {sortedIntegrations.length === 0 ? (
            <CalendarEmpty
              icon={<PlusIcon size={20} />}
              title={t('no_channels', 'No channels yet')}
              hint={t(
                'connect_a_channel_hint',
                'Connect a social account to start scheduling.'
              )}
            >
              <AddProviderButton update={() => update(true)} />
            </CalendarEmpty>
          ) : (
            <>
              <HeaderNewPost />
              <CalendarLists />
              <Filters />
              <div className="flex-1 flex min-w-0">
                <Calendar />
              </div>
            </>
          )}
        </div>
      </CalendarWeekProvider>
    </DNDProvider>
  );
};
