'use client';

import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import {
  AddProviderButton,
  CustomVariables,
} from '@post0/frontend/components/launches/add.provider.component';
import { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { groupBy, orderBy } from 'lodash';
import {
  CalendarWeekProvider,
  useCalendar,
} from '@post0/frontend/components/launches/calendar.context';
import { CalendarLists, CalendarNav } from '@post0/frontend/components/launches/calendar.nav';
import { Filters } from '@post0/frontend/components/launches/filters';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import clsx from 'clsx';
import { useUser } from '../layout/user.context';
import { Menu } from '@post0/frontend/components/launches/menu/menu';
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
import { Input } from '@post0/react/form/input';
import { Button } from '@post0/react/form/button';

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
interface MenuComponentInterface {
  refreshChannel: (
    integration: Integration & {
      identifier: string;
    }
  ) => () => void;
  continueIntegration: (integration: Integration) => () => void;
  totalNonDisabledChannels: number;
  mutate: (shouldReload?: boolean) => void;
  update: (shouldReload: boolean) => void;
}
export const OpenClose: FC<{
  isOpen: boolean;
}> = (props) => {
  const { isOpen } = props;
  return (
    <svg
      width="11"
      height="6"
      viewBox="0 0 22 12"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={clsx(
        'rotate-180 transition-all',
        isOpen ? 'rotate-180' : 'rotate-90'
      )}
    >
      <path
        d="M21.9245 11.3823C21.8489 11.5651 21.7207 11.7213 21.5563 11.8312C21.3919 11.9411 21.1986 11.9998 21.0008 11.9998H1.00079C0.802892 12 0.609399 11.9414 0.444805 11.8315C0.280212 11.7217 0.151917 11.5654 0.076165 11.3826C0.000412494 11.1998 -0.0193921 10.9986 0.0192583 10.8045C0.0579087 10.6104 0.153276 10.4322 0.293288 10.2923L10.2933 0.29231C10.3862 0.199333 10.4964 0.125575 10.6178 0.0752506C10.7392 0.0249263 10.8694 -0.000976562 11.0008 -0.000976562C11.1322 -0.000976562 11.2623 0.0249263 11.3837 0.0752506C11.5051 0.125575 11.6154 0.199333 11.7083 0.29231L21.7083 10.2923C21.8481 10.4322 21.9433 10.6105 21.9818 10.8045C22.0202 10.9985 22.0003 11.1996 21.9245 11.3823Z"
        fill="currentColor"
      />
    </svg>
  );
};
const EditGroupNameModal: FC<{
  name: string;
  id: string;
  close: () => void;
  resolve: (value: string) => void;
}> = (props) => {
  const t = useT();
  const { close, name, id, resolve } = props;
  const fetch = useFetch();
  const toaster = useToaster();
  const [groupName, setGroupName] = useState<string>(name);
  const save = useCallback(async () => {
    const response = await fetch(`/integrations/customers/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name: groupName }),
    });
    if (!response.ok) {
      const { message } = await response.json().catch(() => ({} as any));
      toaster.show(
        (Array.isArray(message) ? message[0] : message) ||
          t('could_not_save_group', 'Could not save the group.'),
        'warning'
      );
      return;
    }
    resolve(groupName);
    close();
  }, [groupName, id]);
  return (
    <div>
      <Input
        name="name"
        disableForm={true}
        label={t('group_name', 'Name')}
        value={groupName}
        onChange={(e) => setGroupName(e.target.value)}
      />
      <Button onClick={save} className="mt-[16px]">
        {t('save', 'Save')}
      </Button>
    </div>
  );
};

const EditPencil = () => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
    >
      <path
        d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const MenuGroupComponent: FC<
  MenuComponentInterface & {
    channelOrder: ReturnType<typeof useChannelOrder>;
    changeItemGroup: (id: string, group: string) => void;
    group: {
      id: string;
      name: string;
      values: Array<
        Integration & {
          identifier: string;
          changeProfilePicture: boolean;
          changeNickName: boolean;
        }
      >;
    };
  }
> = (props) => {
  const {
    group,
    mutate,
    update,
    continueIntegration,
    totalNonDisabledChannels,
    refreshChannel,
    changeItemGroup,
  } = props;
  const t = useT();
  const modals = useModals();
  const toaster = useToaster();
  const [isOpen, setIsOpen] = useState(
    !!+(localStorage.getItem(group.name + '_isOpen') || '1')
  );
  const user = useUser();
  const orderKey = JSON.stringify(['channel-order', user?.id, user?.orgId, group.id]);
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
  const order = pending || (props.channelOrder.ids?.length ? props.channelOrder.ids : cached);
  const ranks = new Map(order.map((id, index) => [id, index]));
  const rows = [...group.values].sort(
    (a, b) => (ranks.get(a.id) ?? order.length) - (ranks.get(b.id) ?? order.length)
  );
  const move = (id: string, target: number) => {
    const ids = rows.map((row) => row.id);
    const from = ids.indexOf(id);
    if (from < 0 || target < 0 || target >= ids.length || from === target) return;
    ids.splice(from, 1);
    ids.splice(target, 0, id);
    setPending(ids);
    announce(rows[from].name + ' · ' + (target + 1) + ' / ' + ids.length);
    props.channelOrder.save(ids).then(() => {
      setCached(ids);
      try {
        localStorage.setItem(orderKey, JSON.stringify(ids));
      } catch {
        // The server already saved the order. Browser storage is optional.
      }
    }).catch(() => {
      toaster.show(t('order_not_saved', 'Channel order could not be saved.'), 'warning');
    }).finally(() => {
      setPending(current => current === ids ? undefined : current);
    });
  };
  const editGroupName = useCallback(
    async (e: any) => {
      e.stopPropagation();
      const val: string | undefined = await new Promise((resolve) => {
        modals.openModal({
          title: t('edit_group_name', 'Edit group name'),
          onClose: () => resolve(undefined),
          children: (close) => (
            <EditGroupNameModal
              name={group.name}
              id={group.id}
              close={close}
              resolve={resolve}
            />
          ),
        });
      });
      if (!val) {
        return;
      }
      await mutate();
      toaster.show(t('group_updated', 'Group Updated'), 'success');
    },
    [group.name, group.id, mutate, modals, t]
  );
  const changeOpenClose = useCallback(
    (e: any) => {
      setIsOpen(!isOpen);
      localStorage.setItem(group.name + '_isOpen', isOpen ? '0' : '1');
      e.stopPropagation();
    },
    [isOpen]
  );
  const [collectedProps, drop] = useDrop(() => ({
    accept: 'menu',
    drop: (
      item: {
        id: string;
      },
      monitor
    ) => {
      if (!monitor.didDrop() && !group.values.some((row) => row.id === item.id)) {
        changeItemGroup(item.id, group.id);
      }
    },
    collect: (monitor) => ({
      isOver: !!monitor.isOver(),
    }),
  }), [group, changeItemGroup]);
  return (
    <div
      className={clsx(
        'flex flex-col gap-[2px] rounded-[10px]',
        collectedProps.isOver && 'bg-post0-fill'
      )}
      // @ts-ignore
      ref={drop}
    >
      {!!group.name && (
        <div
          className="group h-[28px] flex items-center gap-[6px] px-[10px] text-[12px] font-[600] text-post0-muted cursor-pointer"
          onClick={changeOpenClose}
        >
          <OpenClose isOpen={isOpen} />
          <span className="flex-1 min-w-0 truncate">{group.name}</span>
          <span
            className="hidden group-hover:block hover:text-post0-ink"
            onClick={editGroupName}
          >
            <EditPencil />
          </span>
        </div>
      )}
      <div className={clsx('flex flex-col gap-[2px]', !isOpen && 'hidden')}>
        <span className="sr-only" role="status">{announcement}</span>
        {rows.map((integration, index) => (
          <MenuComponent
            key={integration.id}
            index={index}
            move={move}
            groupId={group.id}
            integration={integration}
            mutate={mutate}
            continueIntegration={continueIntegration}
            update={update}
            refreshChannel={refreshChannel}
            totalNonDisabledChannels={totalNonDisabledChannels}
          />
        ))}
      </div>
    </div>
  );
};
export const MenuComponent: FC<
  MenuComponentInterface & {
    index: number;
    groupId: string;
    move: (id: string, index: number) => void;
    integration: Integration & {
      identifier: string;
      changeProfilePicture: boolean;
      changeNickName: boolean;
      refreshNeeded?: boolean;
      display?: string;
    };
  }
> = (props) => {
  const {
    totalNonDisabledChannels,
    continueIntegration,
    refreshChannel,
    mutate,
    update,
    integration,
  } = props;
  const user = useUser();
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
  const needsFix = integration.inBetweenSteps || integration.refreshNeeded;
  const active =
    selectedChannels?.length === 1 && selectedChannels[0] === integration.id;
  // a channel row filters the calendar to that channel, again to show all
  const choose = needsFix
    ? integration.refreshNeeded
      ? refreshChannel(integration)
      : continueIntegration(integration)
    : () => setSelectedChannels(active ? null : [integration.id]);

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
        {...(needsFix
          ? {
              'data-tooltip-id': 'tooltip',
              'data-tooltip-content': integration.refreshNeeded
                ? t(
                    'channel_disconnected_click_to_reconnect',
                    'Channel disconnected, click to reconnect.'
                  )
                : t('continue_setup', 'Finish setting up this channel'),
            }
          : integration.disabled &&
            !user?.unlimitedChannels &&
            totalNonDisabledChannels === user?.totalChannels
          ? {
              'data-tooltip-id': 'tooltip',
              'data-tooltip-content': t(
                'channel_disabled_upgrade_plan',
                'This channel is disabled, please upgrade your plan to enable it.'
              ),
            }
          : {})}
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
          {needsFix && (
            <span className="absolute -top-[3px] -end-[3px] w-[13px] h-[13px] rounded-full bg-post0-accent text-white text-[9px] font-[700] flex items-center justify-center">
              !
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
        <Menu
          canChangeProfilePicture={integration.changeProfilePicture}
          canChangeNickName={integration.changeNickName}
          refreshChannel={refreshChannel}
          mutate={mutate}
          onChange={update}
          id={integration.id}
          canEnable={
            integration.disabled &&
            (user?.unlimitedChannels || (user?.totalChannels || 0) > totalNonDisabledChannels)
          }
          canDisable={!integration.disabled}
        />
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
  const fetch = useFetch();
  const router = useRouter();
  const search = useSearchParams();
  const toast = useToaster();
  const fireEvents = useFireEvents();
  const t = useT();
  const [reload, setReload] = useState(false);
  const { isLoading, data: integrations, mutate } = useIntegrationList();

  const totalNonDisabledChannels = useMemo(() => {
    return (
      integrations?.filter((integration: any) => !integration.disabled)
        ?.length || 0
    );
  }, [integrations]);
  const changeItemGroup = useCallback(
    async (id: string, group: string) => {
      mutate(
        integrations.map((integration: any) => {
          if (integration.id === id) {
            return {
              ...integration,
              customer: {
                id: group,
              },
            };
          }
          return integration;
        }),
        false
      );
      await fetch(`/integrations/${id}/group`, {
        method: 'PUT',
        body: JSON.stringify({
          group,
        }),
      });
      mutate();
    },
    [integrations]
  );
  const sortedIntegrations = useMemo(() => {
    return orderBy(
      integrations,
      ['type', 'disabled', 'identifier'],
      ['desc', 'asc', 'asc']
    );
  }, [integrations]);
  const menuIntegrations = useMemo(() => {
    return orderBy(
      Object.values(
        groupBy(sortedIntegrations, (o) => o?.customer?.id || '')
      ).map((p) => ({
        name: (p[0].customer?.name || '') as string,
        id: (p[0].customer?.id || '') as string,
        isEmpty: p.length === 0,
        values: orderBy(
          p,
          ['type', 'disabled', 'identifier'],
          ['desc', 'asc', 'asc']
        ),
      })),
      ['isEmpty', 'name'],
      ['desc', 'asc']
    );
  }, [sortedIntegrations]);
  const update = useCallback(async (shouldReload: boolean) => {
    if (shouldReload) {
      setReload(true);
    }
    await mutate();
    if (shouldReload) {
      setReload(false);
    }
  }, []);
  const continueIntegration = useCallback(
    (integration: any) => async () => {
      router.push(
        `/launches?added=${integration.identifier}&continue=${integration.id}`
      );
    },
    []
  );
  const refreshChannel = useRefreshChannel();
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
        <CalendarNav update={() => update(true)}>
          {menuIntegrations.map((menu) => (
            <MenuGroupComponent
              channelOrder={channelOrder}
              changeItemGroup={changeItemGroup}
              key={JSON.stringify([user?.id, user?.orgId, menu.id])}
              group={menu}
              mutate={mutate}
              continueIntegration={continueIntegration}
              update={update}
              refreshChannel={refreshChannel}
              totalNonDisabledChannels={totalNonDisabledChannels}
            />
          ))}
        </CalendarNav>
        <div className="flex-1 min-w-0 flex flex-col gap-[20px] pt-[4px] mobile:min-h-[600px]">
          {sortedIntegrations.length === 0 ? (
            <CalendarEmpty
              icon={<PlusIcon size={20} />}
              title={t('no_channels', 'No channels yet')}
              hint={t(
                'connect_a_channel_hint',
                'Connect TikTok, Instagram or YouTube to start scheduling.'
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
