import { getT } from '@gitroom/react/translation/get.translation.service.backend';

export const dynamic = 'force-dynamic';
import { ReactNode } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import loadDynamic from 'next/dynamic';
import { TestimonialComponent } from '@gitroom/frontend/components/auth/testimonial.component';
import { AttributionComponent } from '@gitroom/frontend/components/auth/attribution.component';
import { LogoTextComponent } from '@gitroom/frontend/components/ui/logo-text.component';
import { MantineWrapper } from '@gitroom/react/helpers/mantine.wrapper';
import { Toaster } from '@gitroom/react/toaster/toaster';
import {
  CUSTOMER_BRAND_NAME,
  CUSTOMER_LEGAL_NAME,
} from '@gitroom/helpers/configuration/brand.config';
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
      <div className="bg-[#0E0E0E] flex flex-col flex-1 p-[12px] gap-[12px] min-h-screen w-screen text-white">
        {/*<style>{`html, body {overflow-x: hidden;}`}</style>*/}
        <ReturnUrlComponent />
        <AttributionComponent />
        <div className="flex flex-1 gap-[12px]">
          <div className="flex flex-col py-[40px] px-[20px] flex-1 lg:w-[600px] lg:flex-none rounded-[12px] text-white p-[12px] bg-[#1A1919]">
            <div className="w-full max-w-[440px] mx-auto justify-center gap-[20px] h-full flex flex-col text-white">
              <LogoTextComponent />
              <div className="flex">{children}</div>
            </div>
          </div>
          <div className="text-[36px] flex-1 pt-[88px] hidden lg:flex flex-col items-center">
            <div className="text-center">
              Over <span className="text-[42px] text-[#FC69FF]">20,000+</span>{' '}
              Entrepreneurs use
              <br />
              {CUSTOMER_BRAND_NAME} To Grow Their Social Presence
            </div>
            <TestimonialComponent />
          </div>
        </div>
        <footer className="text-[12px] text-white/50 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-3">
          <span>
            © {new Date().getFullYear()} {CUSTOMER_LEGAL_NAME}. All rights
            reserved.
          </span>
          <span className="hidden sm:inline">·</span>
          <Link href="/terms" className="hover:text-white underline">
            Terms of Service
          </Link>
          <span className="hidden sm:inline">·</span>
          <Link href="/privacy" className="hover:text-white underline">
            Privacy Policy
          </Link>
        </footer>
      </div>
    </MantineWrapper>
  );
}
