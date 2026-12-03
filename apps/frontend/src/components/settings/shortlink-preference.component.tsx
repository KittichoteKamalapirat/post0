'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import useSWR from 'swr';
import {
  SettingsRow,
  SettingsSection,
  SettingsSelect,
} from '@post0/frontend/components/design/primitives';
import { useToaster } from '@post0/react/toaster/toaster';
import { useT } from '@post0/react/translation/get.transation.service.client';

type ShortLinkPreference = 'ASK' | 'YES' | 'NO';

interface ShortlinkPreferenceResponse {
  shortlink: ShortLinkPreference;
}

export const useShortlinkPreference = () => {
  const fetch = useFetch();

  const load = useCallback(async () => {
    return (await fetch('/settings/shortlink')).json();
  }, []);

  return useSWR<ShortlinkPreferenceResponse>('shortlink-preference', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
  });
};

const ShortlinkPreferenceComponent = () => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { data, isLoading, mutate } = useShortlinkPreference();

  const [localValue, setLocalValue] = useState<ShortLinkPreference>('ASK');

  // Sync local state with fetched data
  useEffect(() => {
    if (data?.shortlink) {
      setLocalValue(data.shortlink);
    }
  }, [data]);

  const handleChange = useCallback(
    async (event: React.ChangeEvent<HTMLSelectElement>) => {
      const newValue = event.target.value as ShortLinkPreference;

      // Update local state immediately
      setLocalValue(newValue);

      await fetch('/settings/shortlink', {
        method: 'POST',
        body: JSON.stringify({ shortlink: newValue }),
      });

      mutate({ shortlink: newValue });
      toaster.show(t('settings_updated', 'Settings updated'), 'success');
    },
    [fetch, mutate, toaster, t]
  );

  if (isLoading) {
    return (
      <SettingsSection title={t('shortlink_settings', 'Shortlink Settings')}>
        <SettingsRow label={t('loading', 'Loading...')} />
      </SettingsSection>
    );
  }

  return (
    <SettingsSection title={t('shortlink_settings', 'Shortlink Settings')}>
      <SettingsRow
        label={t('shortlink_preference', 'Shortlink Preference')}
        description={t(
          'shortlink_preference_description',
          'Control how URLs in your posts are handled. Shortlinks provide click statistics.'
        )}
        stack
      >
        <SettingsSelect
          label={t('shortlink_preference', 'Shortlink Preference')}
          value={localValue}
          onChange={handleChange}
        >
          <option value="ASK">{t('shortlink_ask', 'Ask every time')}</option>
          <option value="YES">{t('shortlink_yes', 'Always shortlink')}</option>
          <option value="NO">{t('shortlink_no', 'Never shortlink')}</option>
        </SettingsSelect>
      </SettingsRow>
    </SettingsSection>
  );
};

export default ShortlinkPreferenceComponent;
