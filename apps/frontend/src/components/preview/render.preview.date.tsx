'use client';

import { FC } from 'react';
import {
  fromUtc,
  getTimezone,
  newDayjs,
} from '@post0/frontend/components/layout/set.timezone';
import { useUser } from '@post0/frontend/components/layout/user.context';

export const RenderPreviewDate: FC<{ date: string }> = ({ date }) => {
  // the timezone comes with the user, the date is drawn again once it is known
  useUser();
  const local = fromUtc(date);
  const sameYear = local.year() === newDayjs().year();

  return (
    <>
      <span className="whitespace-nowrap">
        {local.format(sameYear ? 'ddd, MMM D · h:mm A' : 'ddd, MMM D, YYYY · h:mm A')}
      </span>{' '}
      <span className="whitespace-nowrap text-textItemBlur">
        {getTimezone().replace(/_/g, ' ')}
      </span>
    </>
  );
};
