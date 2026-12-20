import { getT } from '@post0/react/translation/get.translation.service.backend';

export const dynamic = 'force-dynamic';
import { ReactNode } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import loadDynamic from 'next/dynamic';
import { WeekGlimpse } from '@post0/frontend/components/auth/week.glimpse';
import { AttributionComponent } from '@post0/frontend/components/auth/attribution.component';
import { Brand } from '@post0/frontend/components/design/primitives';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';
import { MantineWrapper } from '@post0/react/helpers/mantine.wrapper';
import { Toaster } from '@post0/react/toaster/toaster';
import {
  CUSTOMER_BRAND_NAME,
  CUSTOMER_LEGAL_NAME,
} from '@post0/helpers/configuration/brand.config';
// Sign-in pages have no search value; keep them out of the index.
export const metadata: Metadata = { robots: { index: false, follow: true } };
const ReturnUrlComponent = loadDynamic(() => import('./return.url.component'));
export default async function AuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  const t = await getT();

  return (
    <MantineWrapper>
      <Toaster />
      <ReturnUrlComponent />
      <AttributionComponent />
      <div className="min-h-screen w-screen flex bg-post0-canvas text-post0-ink mobile:flex-col">
        <section className="flex-1 min-w-0 flex flex-col px-[48px] py-[36px] mobile:px-[20px] mobile:py-[24px] mobile:flex-none">
          <Link href="/" className="block w-fit"><Brand name={CUSTOMER_BRAND_NAME} /></Link>
          {/* The pitch and the sample week sit centred in the panel on
              desktop. Phones keep just the logo, so the form's own heading
              is the only headline. */}
          <div className="my-auto w-full max-w-[640px] self-center py-[40px] mobile:hidden">
            <h1 className="text-[44px] font-[700] tracking-[-0.03em] leading-[1.02]">
              {t('one_video', 'One video.')}
              <br />
              {t('everywhere_you_post', 'Everywhere you post.')}
            </h1>
            <p className="mt-[14px] max-w-[410px] text-[16px] text-post0-muted">
              {t(
                'auth_intro',
                'Make it once, pick your channels, pick a time. Your week stays full while you get back to work.'
              )}
            </p>
            <WeekGlimpse
              title={t('your_week_at_a_glance', 'Your week, at a glance')}
              className="mt-[36px]"
            />
          </div>
          <footer className="pt-[8px] flex flex-wrap gap-x-[14px] gap-y-[4px] text-[12.5px] text-post0-muted mobile:hidden">
            <span>
              © {new Date().getFullYear()} {CUSTOMER_LEGAL_NAME}
            </span>
            <Link href="/terms" className="hover:text-post0-ink">
              {t('terms_of_service', 'Terms of Service')}
            </Link>
            <Link href="/privacy" className="hover:text-post0-ink">
              {t('privacy_policy', 'Privacy Policy')}
            </Link>
            <a href={POST0_SITE.sourceUrl} className="hover:text-post0-ink">
              {t('source_code', 'Source code')}
            </a>
          </footer>
        </section>
        <section className="w-[520px] shrink-0 bg-white border-s border-post0-hair flex items-center justify-center px-[40px] py-[48px] mobile:w-full mobile:flex-1 mobile:items-start mobile:border-s-0 mobile:border-t mobile:px-[20px] mobile:py-[28px]">
          <div className="w-full max-w-[340px] flex">{children}</div>
        </section>
      </div>
    </MantineWrapper>
  );
}
