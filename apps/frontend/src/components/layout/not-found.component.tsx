import Link from 'next/link';
import { cookies } from 'next/headers';
import { getT } from '@post0/react/translation/get.translation.service.backend';
import {
  Brand,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
import { CUSTOMER_BRAND_NAME } from '@post0/helpers/configuration/brand.config';

export const NotFoundComponent = async () => {
  const t = await getT();
  const logged = !!(await cookies()).get('auth')?.name;
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-[28px] px-[16px] py-[32px] text-post0-ink">
      <Brand name={CUSTOMER_BRAND_NAME} />
      <div className="flex w-full max-w-[440px] flex-col items-center gap-[20px] rounded-[12px] border border-post0-line bg-white px-[28px] py-[36px] text-center">
        <div className="flex flex-col gap-[8px]">
          <h1 className="text-[22px] font-[600]">
            {t('page_not_found', 'Page not found')}
          </h1>
          <p className="text-[14px] text-post0-muted">
            {t(
              'page_not_found_description',
              'The page you are looking for does not exist or has moved.'
            )}
          </p>
        </div>
        <Link
          href={logged ? '/launches' : '/'}
          className={`inline-flex h-[44px] w-full px-[20px] text-[14px] ${pillPrimaryClassName}`}
        >
          {t('back_to_brand', 'Back to {{brand}}', {
            brand: CUSTOMER_BRAND_NAME,
          })}
        </Link>
      </div>
    </main>
  );
};
