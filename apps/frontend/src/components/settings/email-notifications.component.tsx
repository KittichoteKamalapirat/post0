'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import useSWR from 'swr';
import {
  SettingsRow,
  SettingsSection,
  Switch,
} from '@post0/frontend/components/design/primitives';
import { useToaster } from '@post0/react/toaster/toaster';
import { useT } from '@post0/react/translation/get.transation.service.client';

interface EmailNotifications {
  sendSuccessEmails: boolean;
  sendFailureEmails: boolean;
  sendStreakEmails: boolean;
  sendWeeklyScoreEmails: boolean;
  sendMilestoneEmails: boolean;
  sendWeeklyResultEmails: boolean;
}

export const useEmailNotifications = () => {
  const fetch = useFetch();

  const load = useCallback(async () => {
    return (await fetch('/user/email-notifications')).json();
  }, []);

  // seoInAnyWorkspace, milestonesEnabled and weeklyResultEnabled are not
  // settings: they say whether to offer the last three
  return useSWR<
    EmailNotifications & {
      seoInAnyWorkspace: boolean;
      milestonesEnabled: boolean;
      weeklyResultEnabled: boolean;
    }
  >(
    'email-notifications',
    load,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      revalidateIfStale: false,
      revalidateOnMount: true,
      refreshWhenHidden: false,
      refreshWhenOffline: false,
    }
  );
};

const EmailNotificationsComponent = () => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { data, isLoading } = useEmailNotifications();

  const [localSettings, setLocalSettings] = useState<EmailNotifications>({
    sendSuccessEmails: true,
    sendFailureEmails: true,
    sendStreakEmails: true,
    sendWeeklyScoreEmails: true,
    sendMilestoneEmails: true,
    sendWeeklyResultEmails: true,
  });

  // Keep a ref to always have the latest state
  const settingsRef = useRef(localSettings);
  settingsRef.current = localSettings;

  // Sync local state with fetched data
  useEffect(() => {
    if (data) {
      const {
        seoInAnyWorkspace: _,
        milestonesEnabled: __,
        weeklyResultEnabled: ___,
        ...settings
      } = data;
      setLocalSettings(settings);
    }
  }, [data]);

  const updateSetting = useCallback(
    async (key: keyof EmailNotifications, value: boolean) => {
      // Use ref to get the latest state
      const currentSettings = settingsRef.current;
      const newData = {
        ...currentSettings,
        [key]: value,
      };

      // Update local state immediately
      setLocalSettings(newData);

      await fetch('/user/email-notifications', {
        method: 'POST',
        body: JSON.stringify(newData),
      });

      toaster.show(t('settings_updated', 'Settings updated'), 'success');
    },
    []
  );

  if (isLoading) {
    return (
      <SettingsSection title={t('email_notifications', 'Email notifications')}>
        <SettingsRow label={t('loading', 'Loading...')} />
      </SettingsSection>
    );
  }

  const rows: {
    key: keyof EmailNotifications;
    label: string;
    description: string;
  }[] = [
    {
      key: 'sendSuccessEmails',
      label: t('success_emails', 'Success emails'),
      description: t(
        'success_emails_description',
        'Receive email notifications when posts are published successfully'
      ),
    },
    {
      key: 'sendFailureEmails',
      label: t('failure_emails', 'Failure emails'),
      description: t(
        'failure_emails_description',
        'Receive email notifications when posts fail to publish'
      ),
    },
    {
      key: 'sendStreakEmails',
      label: t('streak_emails', 'Streak reminder emails'),
      description: t(
        'streak_emails_description',
        'Receive email reminders when your posting streak is about to end'
      ),
    },
  ];
  if (data?.seoInAnyWorkspace) {
    rows.push({
      key: 'sendWeeklyScoreEmails',
      label: t('weekly_score_emails', 'Weekly SEO emails'),
      description: t(
        'weekly_score_emails_description',
        "Receive your workspace's weekly AI score and Google rank by email"
      ),
    });
  }
  if (data?.milestonesEnabled) {
    rows.push({
      key: 'sendMilestoneEmails',
      label: t('milestone_emails', 'Milestone emails'),
      description: t(
        'milestone_emails_description',
        'Receive an email when a post passes 1,000 views or more and is your best yet'
      ),
    });
  }
  if (data?.weeklyResultEnabled) {
    rows.push({
      key: 'sendWeeklyResultEmails',
      label: t('weekly_result_emails', 'Weekly result emails'),
      description: t(
        'weekly_result_emails_description',
        'Receive an email on Mondays with the views of your week and your best post'
      ),
    });
  }

  return (
    <SettingsSection title={t('email_notifications', 'Email notifications')}>
      {rows.map((row) => (
        <SettingsRow
          key={row.key}
          label={row.label}
          description={row.description}
        >
          <Switch
            on={localSettings[row.key]}
            label={row.label}
            onChange={() => updateSetting(row.key, !localSettings[row.key])}
          />
        </SettingsRow>
      ))}
    </SettingsSection>
  );
};

export default EmailNotificationsComponent;
