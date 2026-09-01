'use client';

import { CUSTOMER_BRAND_NAME } from '@gitroom/helpers/configuration/brand.config';

export const Logo = () => {
  return (
    <img
      src="/postiz.svg"
      width={60}
      height={60}
      alt={`${CUSTOMER_BRAND_NAME} logo`}
      className="mt-[8px] min-w-[60px] min-h-[60px]"
    />
  );
};
