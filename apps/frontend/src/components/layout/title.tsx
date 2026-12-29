'use client';

import { usePathname } from 'next/navigation';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  useCurrentPath,
  useMenuItem,
  usePlaces,
} from '@post0/frontend/components/layout/top.menu';
export const Title = () => {
  const path = usePathname();
  const current = useCurrentPath();
  const places = usePlaces();
  const { all: menuItems } = useMenuItem();
  const t = useT();
  const currentTitle = path === '/profile'
    ? t('my_profile', 'My profile')
    : menuItems.find((item) =>
        current ? item.path === current : path.includes(item.path)
      )?.name;
  // on phones the pages of a place sit in a row under the title, so there it
  // names the place
  const place = places.find(
    ({ items }) =>
      items.length > 1 && items.some((item) => item.path === current)
  );

  return (
    <h1 className="truncate">
      <span className={place && 'mobile:hidden'}>{currentTitle}</span>
      {place && <span className="hidden mobile:inline">{place.name}</span>}
    </h1>
  );
};
