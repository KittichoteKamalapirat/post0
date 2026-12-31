import { SentryComponent } from '@post0/frontend/components/layout/sentry.component';

export const dynamic = 'force-dynamic';
import '../global.scss';
import 'react-tooltip/dist/react-tooltip.css';
import '@copilotkit/react-ui/styles.css';
import LayoutContext from '@post0/frontend/components/layout/layout.context';
import { ReactNode } from 'react';
import PlausibleProvider from 'next-plausible';
import { VariableContextComponent } from '@post0/react/helpers/variable.context';
import { Fragment } from 'react';
import UtmSaver from '@post0/helpers/utils/utm.saver';
import { DubAnalytics } from '@post0/frontend/components/layout/dubAnalytics';
import { FacebookComponent } from '@post0/frontend/components/layout/facebook.component';
import { GoogleTagManagerComponent } from '@post0/frontend/components/layout/gtm.component';
import { PostHogComponent } from '@post0/frontend/components/layout/posthog.component';
import { cookies, headers } from 'next/headers';
import {
  cookieName,
  fallbackLng,
} from '@post0/react/translation/i18n.config';
import { HtmlComponent } from '@post0/frontend/components/layout/html.component';
import Script from 'next/script';
import { ChangeDirClient } from '@post0/frontend/components/new-layout/change.dir.client';
import {
  isLaunchpadHost,
  LAUNCHPAD_MODE,
  launchpadUrl,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import { CUSTOMER_BRAND_DOMAIN } from '@post0/helpers/configuration/brand.config';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const language = cookieStore.get(cookieName)?.value || fallbackLng;
  // The launch site has its own address and its own session cookie there, so
  // its pages call the API on that address
  const launchpad = isLaunchpadHost((await headers()).get('host'));
  const launchpadMode = cookieStore.get(LAUNCHPAD_MODE)?.value;
  const backendUrl = launchpad
    ? `${launchpadUrl()}/api`
    : process.env.NEXT_PUBLIC_BACKEND_URL!;
  const Plausible = !!process.env.STRIPE_PUBLISHABLE_KEY
    ? PlausibleProvider
    : Fragment;
  return (
    <html
      // the launch site also has its own look (launchpad.scss)
      {...(launchpad && {
        className: 'launchpad',
        'data-mode': ['light', 'dark'].find((mode) => mode === launchpadMode),
      })}
    >
      <head>
        <link rel="icon" href="/favicon.png" sizes="any" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        {!!process.env.DATAFAST_WEBSITE_ID && (
          <Script
            data-website-id={process.env.DATAFAST_WEBSITE_ID}
            data-domain={CUSTOMER_BRAND_DOMAIN}
            src="https://datafa.st/js/script.js"
            strategy="afterInteractive"
          />
        )}
      </head>
      <ChangeDirClient />
      <body className="text-primary !bg-primary">
        <VariableContextComponent
          storageProvider={
            process.env.STORAGE_PROVIDER! as 'local' | 'cloudflare'
          }
          environment={process.env.NODE_ENV!}
          backendUrl={backendUrl}
          plontoKey={process.env.NEXT_PUBLIC_POLOTNO!}
          stripeClient={process.env.STRIPE_PUBLISHABLE_KEY!}
          isChatBase={!!process.env.CHATBASE_TOKEN}
          billingEnabled={!!process.env.STRIPE_PUBLISHABLE_KEY}
          discordUrl={process.env.NEXT_PUBLIC_DISCORD_SUPPORT!}
          frontEndUrl={process.env.FRONTEND_URL!}
          isGeneral={!!process.env.IS_GENERAL}
          genericOauth={!!process.env.POST0_GENERIC_OAUTH}
          oauthLogoUrl={process.env.NEXT_PUBLIC_POST0_OAUTH_LOGO_URL!}
          oauthDisplayName={process.env.NEXT_PUBLIC_POST0_OAUTH_DISPLAY_NAME!}
          uploadDirectory={process.env.NEXT_PUBLIC_UPLOAD_STATIC_DIRECTORY!}
          cloudflareUrl={process.env.CLOUDFLARE_BUCKET_URL || ''}
          mainUrl={process.env.MAIN_URL || ''}
          mcpUrl={process.env.MCP_URL}
          dub={!!process.env.STRIPE_PUBLISHABLE_KEY}
          facebookPixel={process.env.NEXT_PUBLIC_FACEBOOK_PIXEL!}
          telegramBotName={process.env.TELEGRAM_BOT_NAME!}
          neynarClientId={process.env.NEYNAR_CLIENT_ID!}
          appleClientId={process.env.APPLE_CLIENT_ID!}
          isSecured={!process.env.NOT_SECURED}
          disableImageCompression={!!process.env.DISABLE_IMAGE_COMPRESSION}
          disableXAnalytics={!!process.env.DISABLE_X_ANALYTICS}
          sentryDsn={process.env.NEXT_PUBLIC_SENTRY_DSN!}
          extensionId={process.env.EXTENSION_ID || ''}
          googleAdsId={process.env.NEXT_PUBLIC_GTM_ID}
          googleAdsTrialTracking={process.env.NEXT_PUBLIC_TRACKING_TRIAL}
          language={language}
          recaptchaSiteKey={process.env.RECAPTCHA_SITE_KEY || ''}
          post0RevenueCatKey={
            process.env.POST0_ENABLED === 'true'
              ? process.env.POST0_REVENUECAT_WEB_API_KEY || ''
              : ''
          }
          createEnabled={process.env.POST0_CREATE_ENABLED === 'true'}
          toolsEnabled={process.env.POST0_TOOLS_ENABLED === 'true'}
          leagueEnabled={process.env.POST0_LEAGUE_ENABLED === 'true'}
          listeningEnabled={process.env.POST0_LISTENING_ENABLED === 'true'}
          mediaProcessing={
            process.env.STORAGE_PROVIDER === 'cloudflare' &&
            !!process.env.RUNPOD_API_KEY &&
            !!process.env.RUNPOD_ENDPOINT_ID
          }
          transloadit={
            process.env.TRANSLOADIT_AUTH && process.env.TRANSLOADIT_TEMPLATE
              ? [
                  process.env.TRANSLOADIT_AUTH!,
                  process.env.TRANSLOADIT_TEMPLATE!,
                ]
              : []
          }
        >
          <SentryComponent>
            <HtmlComponent />
            <DubAnalytics />
            <FacebookComponent />
            <GoogleTagManagerComponent gtmId={process.env.NEXT_PUBLIC_GTM_ID} />
            <PostHogComponent
              apiKey={process.env.POSTHOG_KEY}
              host={process.env.POSTHOG_HOST}
            />
            <Plausible
              domain={CUSTOMER_BRAND_DOMAIN}
            >
              <LayoutContext>
                <UtmSaver />
                {children}
              </LayoutContext>
            </Plausible>
          </SentryComponent>
        </VariableContextComponent>
      </body>
    </html>
  );
}
