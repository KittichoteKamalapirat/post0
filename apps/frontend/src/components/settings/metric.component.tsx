'use client';

import { SettingsPicker } from '../design/settings-picker';
import React, { useState } from 'react';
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
  const [saving, setSaving] = useState(false);
  const changeMetric = (value: string) => {
    setCurrentMetric(value === 'US');
    localStorage.setItem('isUS', value);
  };

  async function changeTimezone(value: string) {
    if (saving) return;
    setSaving(true);
    setTimezone(value);
    try {
      const response = await fetch('/user/timezone', {
        method: 'POST',
        body: JSON.stringify({ timezoneName: value || null }),
      });
      if (!response.ok) throw new Error();
      window.location.reload();
    } catch {
      setSaving(false);
      setTimezone(timezone);
      toaster.show(t('could_not_save_timezone', 'Could not save the timezone'), 'warning');
    }
  }
  return (
    <SettingsSection title={t('date_and_time', 'Date and time')}>
      <SettingsRow label={t('time_format', 'Time format')} stack>
        <div role="group" aria-label={t('time_format', 'Time format')}
          className="grid grid-cols-2 w-[280px] mobile:w-full rounded-[12px] p-[3px] bg-post0-fill">
          {dateMetrics.map(metric => (
            <button type="button" key={metric.value}
              aria-pressed={metric.value === (currentMetric ? 'US' : 'GLOBAL')}
              onClick={() => changeMetric(metric.value)}
              className="rounded-[9px] py-[7px] px-[3px] text-[13px] mobile:min-h-[44px] text-post0-muted aria-pressed:bg-white aria-pressed:shadow-sm aria-pressed:text-post0-ink aria-pressed:font-[600] focus-visible:ring-2 focus-visible:ring-post0-ink">
              {t(metric.labelKey, metric.label)}
            </button>
          ))}
        </div>
      </SettingsRow>
      <SettingsRow label={t('timezone', 'Timezone')} stack>
        <SettingsPicker
          label={t('timezone', 'Timezone')}
          onChange={changeTimezone}
          value={timezone}
          disabled={saving}
          options={[
            { value: '', label: t('automatic_timezone', 'Automatic ({{timezone}})', {
              timezone: browserTimezone(), interpolation: { escapeValue: false },
            }) },
            ...timezoneOptions.map(zone => ({ value: zone.tzCode, label: zone.label })),
          ]}
        />
      </SettingsRow>
    </SettingsSection>
  );
};

export default MetricComponent;
