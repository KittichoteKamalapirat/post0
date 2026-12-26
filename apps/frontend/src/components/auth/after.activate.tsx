'use client';

import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { LoadingComponent } from '@post0/frontend/components/layout/loading';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useT } from '@post0/react/translation/get.transation.service.client';
import useCookie from 'react-use-cookie';
export const AfterActivate = () => {
  const fetch = useFetch();
  const params = useParams();
  const [showLoader, setShowLoader] = useState(true);
  const run = useRef(false);
  const t = useT();
  const [datafast_visitor_id] = useCookie('datafast_visitor_id');

  useEffect(() => {
    if (!run.current) {
      run.current = true;
      loadCode();
    }
  }, []);
  const loadCode = useCallback(async () => {
    if (params.code) {
      const response = await fetch(`/auth/activate`, {
        method: 'POST',
        body: JSON.stringify({
          code: params.code,
          datafast_visitor_id,
        }),
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (response.headers.get('onboarding')) {
        return;
      }
      const { can } = response.ok
        ? await response.json().catch(() => ({ can: false }))
        : { can: false };
      if (!can) {
        setShowLoader(false);
      }
    }
  }, []);
  return (
    <>
      {showLoader ? (
        <LoadingComponent />
      ) : (
        <>
          {t(
            'activation_link_not_valid',
            'This link has already been used or has expired. If your account is active, sign in. Otherwise, ask for a new link.'
          )}
          <br />
          <Link href="/auth/login" className="underline">
            {t(
              'click_here_to_go_back_to_login',
              'Click here to go back to login'
            )}
          </Link>
          {' · '}
          <Link href="/auth/activate" className="underline">
            {t('send_a_new_activation_link', 'Send a new activation link')}
          </Link>
        </>
      )}
    </>
  );
};
