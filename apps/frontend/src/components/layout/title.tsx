'use client';

import { usePathname } from 'next/navigation';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useMenuItem } from '@post0/frontend/components/layout/top.menu';
export const Title = () => {
  const path = usePathname();
  const { all: menuItems } = useMenuItem();
  const t = useT();
  const currentTitle = path === '/profile'
    ? t('my_profile', 'My profile')
    : menuItems.find((item) => path.includes(item.path))?.name;

  return <h1 className="truncate">{currentTitle}</h1>;
};
