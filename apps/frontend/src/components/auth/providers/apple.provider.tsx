'use client';

import { AppleIcon } from '../../design/apple-icon';
import { useCallback } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
export const AppleProvider = () => {
  const fetch = useFetch();
  const t = useT();
  const gotoLogin = useCallback(async () => {
    const link = await (await fetch('/auth/oauth/APPLE')).text();
    window.location.href = link;
  }, []);
  return (
    <div
      onClick={gotoLogin}
      className="cursor-pointer w-full h-[46px] rounded-full bg-white border border-post0-hair-strong flex justify-center items-center gap-[10px] text-[14.5px] font-[600] text-post0-ink hover:bg-post0-hover transition-colors"
    >
      <span className="text-black">
        <AppleIcon />
      </span>
      <div>{t('continue_with_apple', 'Continue with Apple')}</div>
    </div>
  );
};
