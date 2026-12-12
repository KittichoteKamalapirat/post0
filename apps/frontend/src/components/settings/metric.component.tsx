'use client';

import React, { useCallback, useState } from 'react';
import { isUSCitizen } from '@post0/frontend/components/launches/helpers/isuscitizen.utils';
import timezones from 'timezones-list';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useToaster } from '@post0/react/toaster/toaster';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useUser } from '@post0/frontend/components/layout/user.context';
import {
  browserTimezone,
  isTimezone,
} from '@post0/frontend/components/layout/set.timezone';
import {
  SettingsRow,
  SettingsSection,
  SettingsSelect,
} from '@post0/frontend/components/design/primitives';
// 'US' and 'GLOBAL' are the values already saved in localStorage
const dateMetrics = [
  { labelKey: 'time_format_12_hour', label: '12-hour (1:00 PM)', value: 'US' },
  { labelKey: 'time_format_24_hour', label: '24-hour (13:00)', value: 'GLOBAL' },
];

// the list has names that aren't IANA timezones (Europe/Zaporizhzhia)
const timezoneOptions = timezones.filter((zone) => isTimezone(zone.tzCode));

const MetricComponent = () => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const user = useUser();
  const [currentMetric, setCurrentMetric] = useState(isUSCitizen());
  const [timezone, setTimezone] = useState(user?.timezoneName || '');
  const changeMetric = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const value = event.target.value;
    setCurrentMetric(value === 'US');
    localStorage.setItem('isUS', value);
  };

  const changeTimezone = useCallback(
    async (event: React.ChangeEvent<HTMLSelectElement>) => {
      const value = event.target.value;
      setTimezone(value);
      const response = await fetch('/user/timezone', {
        method: 'POST',
        body: JSON.stringify({ timezoneName: value || null }),
      });

      if (response.status !== 200 && response.status !== 201) {
        setTimezone(user?.timezoneName || '');
        toaster.show(
          t('could_not_save_timezone', 'Could not save the timezone'),
          'warning'
        );
        return;
      }

      // everything on screen was rendered in the previous timezone
      window.location.reload();
    },
    []
  );
  return (
    <SettingsSection title={t('date_and_time', 'Date and time')}>
      <SettingsRow label={t('time_format', 'Time format')} stack>
        <SettingsSelect
          label={t('time_format', 'Time format')}
          onChange={changeMetric}
          value={currentMetric ? 'US' : 'GLOBAL'}
        >
          {dateMetrics.map((metric) => (
            <option key={metric.value} value={metric.value}>
              {t(metric.labelKey, metric.label)}
            </option>
          ))}
        </SettingsSelect>
      </SettingsRow>
      <SettingsRow label={t('timezone', 'Timezone')} stack>
        <SettingsSelect
          label={t('timezone', 'Timezone')}
          onChange={changeTimezone}
          value={timezone}
        >
          <option value="">
            {t('automatic_timezone', 'Automatic ({{timezone}})', {
              timezone: browserTimezone(),
              interpolation: { escapeValue: false },
            })}
          </option>
          {timezoneOptions.map((zone) => (
            <option key={zone.tzCode} value={zone.tzCode}>
              {zone.label}
            </option>
          ))}
        </SettingsSelect>
      </SettingsRow>
    </SettingsSection>
  );
};

export default MetricComponent;
