'use client';

import { CUSTOMER_BRAND_NAME } from '@gitroom/helpers/configuration/brand.config';

export const Logo = () => {
  return (
    <div className="flex flex-col items-center">
      <img
        src="/logo.svg"
        width={60}
        height={60}
        alt={`${CUSTOMER_BRAND_NAME} logo`}
        className="mt-[8px] min-w-[60px] min-h-[60px] dark:hidden"
      />
      <img
        src="/logo-white.svg"
        width={60}
        height={60}
        alt={`${CUSTOMER_BRAND_NAME} logo`}
        className="hidden mt-[8px] min-w-[60px] min-h-[60px] dark:block"
      />
      <div className="text-[13px] font-[600] leading-[1.1] text-center">
        {CUSTOMER_BRAND_NAME}
      </div>
    </div>
  );
};
