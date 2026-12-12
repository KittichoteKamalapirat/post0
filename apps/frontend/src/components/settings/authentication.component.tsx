'use client';

import React from 'react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useUser } from '@post0/frontend/components/layout/user.context';
import {
  SettingsRow,
  SettingsSection,
} from '@post0/frontend/components/design/primitives';

const AuthenticationComponent = () => {
  const t = useT();
  const user = useUser();

  const methods: Record<string, { label: string; showEmail: boolean }> = {
    LOCAL: {
      label: t('auth_method_local', 'Email and password'),
      showEmail: true,
    },
    GITHUB: { label: t('auth_method_github', 'GitHub'), showEmail: true },
    GOOGLE: { label: t('auth_method_google', 'Google'), showEmail: true },
    APPLE: { label: t('auth_method_apple', 'Apple'), showEmail: true },
    FARCASTER: {
      label: t('auth_method_farcaster', 'Farcaster'),
      showEmail: false,
    },
    WALLET: { label: t('auth_method_wallet', 'Wallet'), showEmail: false },
    GENERIC: {
      label: t('auth_method_generic', 'Single sign-on'),
      showEmail: false,
    },
  };

  // Post0 keeps sign-ins in AuthIdentity, so users carry no providerName and
  // this section stays hidden until it reads from there
  const providerName = (user as { providerName?: string } | undefined)
    ?.providerName;
  const method = providerName && methods[providerName];

  if (!method) {
    return null;
  }

  return (
    <SettingsSection title={t('authentication', 'Authentication')}>
      <SettingsRow label={method.label}>
        {method.showEmail && (
          <span className="min-w-0 max-w-[60%] text-[14px] text-post0-muted truncate">
            {user.email}
          </span>
        )}
      </SettingsRow>
    </SettingsSection>
  );
};

export default AuthenticationComponent;
