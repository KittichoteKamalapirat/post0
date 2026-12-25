'use client';

import { FC } from 'react';
import { useT } from '@post0/react/translation/get.transation.service.client';

// On both auth pages: a new Google user can start from either one
export const TermsNotice: FC = () => {
  const t = useT();
  return (
    <div className="text-[12px] text-post0-muted">
      {t('by_registering_you_agree_to_our', 'By registering you agree to our')}
      &nbsp;
      <a
        href="/terms"
        target="_blank"
        className="underline hover:font-bold"
        rel="noopener noreferrer"
      >
        {t('terms_of_service', 'Terms of Service')}
      </a>
      &nbsp;
      {t('and', 'and')}&nbsp;
      <a
        href="/privacy"
        target="_blank"
        rel="noopener noreferrer"
        className="underline hover:font-bold"
      >
        {t('privacy_policy', 'Privacy Policy')}
      </a>
      &nbsp;
    </div>
  );
};
