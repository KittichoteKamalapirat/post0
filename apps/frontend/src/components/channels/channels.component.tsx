'use client';

import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import { FC, useCallback, useMemo, useState } from 'react';
import clsx from 'clsx';
import useSWR from 'swr';
import { orderBy } from 'lodash';
import { useRouter } from 'next/navigation';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { expandPostsList } from '@post0/helpers/utils/posts.list.minify';
import { useIntegrationList } from '@post0/frontend/components/launches/helpers/use.integration.list';
import { CalendarWeekProvider } from '@post0/frontend/components/launches/calendar.context';
import {
  AddProviderComponent,
  useAddProvider,
} from '@post0/frontend/components/launches/add.provider.component';
import { useRefreshChannel } from '@post0/frontend/components/launches/launches.component';
import { Menu } from '@post0/frontend/components/launches/menu/menu';
import { Providers } from '@post0/frontend/components/new-launch/providers/show.all.providers';
import { getProviderSettingsMeta } from '@post0/frontend/components/new-launch/providers/high.order.provider';
import { LoadingComponent } from '@post0/frontend/components/layout/loading';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { fromUtc } from '@post0/frontend/components/layout/set.timezone';
import { isUSCitizen } from '@post0/frontend/components/launches/helpers/isuscitizen.utils';
import { SectionLabel } from '@post0/frontend/components/design/primitives';
import { useToaster } from '@post0/react/toaster/toaster';
import { useT } from '@post0/react/translation/get.transation.service.client';

interface Platform {
  identifier: string;
  name: string;
  isExternal: boolean;
  isWeb3: boolean;
}

const usePlatforms = () => {
  const fetch = useFetch();
  return useSWR<{ social: Platform[]; article: Platform[] }>(
    'integrations-platforms',
    async () => (await fetch('/integrations')).json()
  );
};

// the latest published or the next scheduled post of a channel
const useChannelPost = (id: string, state: 'published' | 'scheduled') => {
  const fetch = useFetch();
  return useSWR(
    `channel-post-${id}-${state}`,
    async () => {
      const params = new URLSearchParams({
        page: '0',
        limit: '1',
        state,
        customer: '',
        integrations: id,
      });
      return (
        expandPostsList(await (await fetch(`/posts/list?${params}`)).json())
          .posts?.[0] || null
      );
    },
    { revalidateOnFocus: false }
  );
};

const PostDate: FC<{ id: string; state: 'published' | 'scheduled' }> = ({
  id,
  state,
}) => {
  const { data } = useChannelPost(id, state);
  return (
    <span className="text-post0-ink">
      {data
        ? fromUtc(data.publishDate).format(
            isUSCitizen() ? 'ddd h:mm A' : 'ddd HH:mm'
          )
        : '–'}
    </span>
  );
};

const Switch: FC<{
  on: boolean;
  label: string;
  disabled?: boolean;
  onChange: () => void;
}> = ({ on, label, disabled, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    disabled={disabled}
    onClick={onChange}
    className={clsx(
      'w-[36px] h-[22px] shrink-0 rounded-full p-[2px] flex transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
      on ? 'bg-post0-ink justify-end' : 'bg-post0-fill-strong justify-start'
    )}
  >
    <span className="w-[18px] h-[18px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.2)]" />
  </button>
);

const ChannelRow: FC<{
  integration: any;
  platform?: Platform;
  canEnable: boolean;
  mutate: () => void;
}> = ({ integration, platform, canEnable, mutate }) => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const router = useRouter();
  const refreshChannel = useRefreshChannel();
  const [saving, setSaving] = useState(false);

  // pausing keeps the channel connected, it only stops posting
  const togglePause = useCallback(async () => {
    setSaving(true);
    try {
      const response = await fetch(
        `/integrations/${integration.disabled ? 'enable' : 'disable'}`,
        {
          method: 'POST',
          body: JSON.stringify({ id: integration.id }),
        }
      );
      if (!response.ok) {
        toaster.show(
          t('channel_update_failed', 'Could not update this channel'),
          'warning'
        );
        return;
      }
      toaster.show(
        integration.disabled
          ? t('channel_enabled', 'Channel Enabled')
          : t('channel_paused', 'Channel paused'),
        'success'
      );
      await mutate();
    } finally {
      setSaving(false);
    }
  }, [integration, mutate]);

  const health = integration.refreshNeeded
    ? {
        tone: 'bg-post0-amber',
        label: t('needs_reconnect', 'Needs reconnect'),
        action: t('reconnect', 'Reconnect'),
        onAction: refreshChannel(integration),
      }
    : integration.inBetweenSteps
    ? {
        tone: 'bg-post0-amber',
        label: t('setup_not_finished', 'Setup not finished'),
        action: t('continue', 'Continue'),
        onAction: () =>
          router.push(
            `/launches?added=${integration.identifier}&continue=${integration.id}`
          ),
      }
    : integration.disabled
    ? { tone: 'bg-post0-muted', label: t('paused', 'Paused') }
    : { tone: 'bg-post0-green', label: t('healthy', 'Healthy') };

  return (
    <div className="min-h-[63px] px-[18px] py-[10px] flex items-center gap-[16px] mobile:flex-wrap mobile:gap-y-[8px] text-[13px]">
      {/* a paused channel fades square tiles only: official icons keep their
          brand colours, and the Paused label already says it */}
      <div className="w-[36px] flex justify-center shrink-0">
        <PlatformIcon
          identifier={integration.identifier}
          size={36}
          tileClassName={clsx(
            'rounded-[10px]',
            integration.disabled && 'opacity-50'
          )}
        />
      </div>
      <div className="w-[220px] min-w-0 mobile:flex-1">
        <div className="text-[14px] font-[600] truncate">
          {integration.name}
        </div>
        <div className="text-[12px] text-post0-muted truncate">
          {platform?.name || integration.identifier}
          {!!integration.display && ` · @${integration.display}`}
        </div>
      </div>
      <div className="w-[190px] flex items-center gap-[6px] min-w-0 mobile:order-last mobile:basis-full mobile:ps-[52px]">
        <span
          className={clsx('w-[7px] h-[7px] rounded-full shrink-0', health.tone)}
        />
        <span className="truncate">{health.label}</span>
        {!!health.action && (
          <button
            type="button"
            onClick={health.onAction}
            className="font-[600] underline underline-offset-2 shrink-0"
          >
            {health.action}
          </button>
        )}
      </div>
      <div className="w-[150px] text-post0-muted mobile:hidden">
        {t('last', 'Last')} <PostDate id={integration.id} state="published" />
      </div>
      <div className="flex-1 text-post0-muted mobile:hidden">
        {t('next', 'Next')} <PostDate id={integration.id} state="scheduled" />
      </div>
      <span
        {...(integration.disabled && !canEnable
          ? {
              'data-tooltip-id': 'tooltip',
              'data-tooltip-content': t(
                'channel_disabled_upgrade_plan',
                'This channel is disabled, please upgrade your plan to enable it.'
              ),
            }
          : {})}
      >
        <Switch
          on={!integration.disabled}
          label={t('post_to_this_channel', 'Post to this channel')}
          disabled={saving || (integration.disabled && !canEnable)}
          onChange={togglePause}
        />
      </span>
      <div className="text-post0-muted [&_svg]:w-[20px] [&_svg]:h-[20px]">
        <Menu
          canChangeProfilePicture={integration.changeProfilePicture}
          canChangeNickName={integration.changeNickName}
          refreshChannel={refreshChannel}
          mutate={mutate}
          onChange={mutate}
          id={integration.id}
          canEnable={integration.disabled && canEnable}
          canDisable={!integration.disabled}
        />
      </div>
    </div>
  );
};

// Where the posts go: connected channels, and the platforms left to connect
export const ChannelsComponent = () => {
  const t = useT();
  const user = useUser();
  const { isLoading, data: integrations, mutate } = useIntegrationList();
  const { data: platforms } = usePlatforms();
  // a second account on a platform that is already connected
  const addAccount = useAddProvider(() => mutate());

  const sorted = useMemo(
    () => orderBy(integrations, ['disabled', 'identifier'], ['asc', 'asc']),
    [integrations]
  );
  const connected = new Set(sorted.map((p: any) => p.identifier));
  const social = platforms?.social || [];
  const enabled = sorted.filter((p: any) => !p.disabled).length;
  const canEnable = (user?.totalChannels || 0) > enabled;

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <LoadingComponent />
      </div>
    );
  }

  return (
    <CalendarWeekProvider integrations={sorted}>
      <div className="flex-1 min-w-0 max-w-[1000px] flex flex-col gap-[28px] pt-[4px] pb-[40px]">
        <p className="text-[14px] text-post0-muted -mt-[8px]">
          {t(
            'channels_intro',
            'Where your posts go. Pause a channel to stop posting without disconnecting it.'
          )}
        </p>
        {!!sorted.length && (
          <section className="flex flex-col gap-[10px]">
            <div className="flex items-baseline justify-between px-[4px]">
              <SectionLabel>
                {t('connected_channels', 'Connected')}
              </SectionLabel>
              <span className="flex items-baseline gap-[12px] text-[12.5px] text-post0-muted">
                {!!social.length &&
                  t('platforms_connected', '{{count}} of {{total}} platforms', {
                    count: social.filter((p) => connected.has(p.identifier))
                      .length,
                    total: social.length,
                  })}
                <button
                  type="button"
                  onClick={addAccount}
                  className="font-[600] text-post0-ink hover:underline"
                >
                  + {t('add_account', 'Add an account')}
                </button>
              </span>
            </div>
            <div className="bg-white border border-post0-line rounded-[20px] divide-y divide-post0-hair">
              {sorted.map((integration: any) => (
                <ChannelRow
                  key={integration.id}
                  integration={integration}
                  platform={social.find(
                    (p) => p.identifier === integration.identifier
                  )}
                  canEnable={canEnable}
                  mutate={mutate}
                />
              ))}
            </div>
          </section>
        )}
        {!!platforms && (
          <section className="flex flex-col gap-[10px]">
            <div className="flex items-baseline justify-between gap-[12px] px-[4px]">
              <SectionLabel>{t('add_a_channel', 'Add a channel')}</SectionLabel>
              <span className="text-[12.5px] text-post0-muted mobile:hidden">
                {t(
                  'add_channel_note',
                  'Takes about a minute. You sign in on the platform.'
                )}
              </span>
            </div>
            <AddProviderComponent
              cards
              about={(identifier) =>
                getProviderSettingsMeta(
                  Providers.find((p) => p.identifier === identifier)?.component
                )?.about
              }
              invite={false}
              update={mutate}
              article={[]}
              social={social.filter((p) => !connected.has(p.identifier)) as any}
            />
          </section>
        )}
      </div>
    </CalendarWeekProvider>
  );
};
