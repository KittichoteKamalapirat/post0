'use client';

import { FC } from 'react';
import Link from 'next/link';
import { useCalendarLabel } from '@post0/frontend/components/layout/top.menu';
import { pillPrimaryClassName } from '@post0/frontend/components/design/primitives';
import { useT } from '@post0/react/translation/get.transation.service.client';

export const ErrComponent: FC = () => {
  const t = useT();
  const calendarLabel = useCalendarLabel();
  return (
    <div className="flex flex-1 items-center justify-center px-[16px] py-[48px]">
      <div className="flex w-full max-w-[440px] flex-col items-center gap-[20px] rounded-[12px] border border-post0-line bg-white px-[28px] py-[36px] text-center">
        <div className="flex flex-col gap-[8px]">
          <h1 className="text-[22px] font-[600] text-post0-ink">
            {t('something_went_wrong', 'Something went wrong')}
          </h1>
          <p className="text-[14px] text-post0-muted">
            {t(
              'err_page_description',
              'We hit a snag loading this page. Reload to try again.'
            )}
          </p>
        </div>
        <div className="flex w-full flex-col items-center gap-[12px]">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className={`inline-flex h-[44px] w-full px-[20px] text-[14px] ${pillPrimaryClassName}`}
          >
            {t('reload_page', 'Reload')}
          </button>
          <Link
            href="/launches"
            className="inline-flex h-[40px] items-center text-[14px] text-post0-muted underline underline-offset-4 transition-colors hover:text-post0-ink"
          >
            {t('go_to_page', 'Go to {{page}}', { page: calendarLabel })}
          </Link>
        </div>
      </div>
    </div>
  );
};
