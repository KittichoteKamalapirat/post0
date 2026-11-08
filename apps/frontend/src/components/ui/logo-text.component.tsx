import React from 'react';
import { CUSTOMER_BRAND_NAME } from '@gitroom/helpers/configuration/brand.config';

export const LogoTextComponent = () => {
  return (
    <span className="inline-flex items-center gap-[8px] text-[24px] font-[700] leading-none text-current">
      <img
        src="/logo.svg"
        width={33}
        height={33}
        alt=""
        className="h-[33px] w-[33px] shrink-0 dark:hidden"
      />
      <img
        src="/logo-white.svg"
        width={33}
        height={33}
        alt=""
        className="hidden h-[33px] w-[33px] shrink-0 dark:block"
      />
      <span>{CUSTOMER_BRAND_NAME}</span>
    </span>
  );
};
