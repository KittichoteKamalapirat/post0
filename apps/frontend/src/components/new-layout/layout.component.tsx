'use client';

import React, { ReactNode, useCallback, useEffect } from 'react';

import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useVariables } from '@post0/react/helpers/variable.context';
import { useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { CheckPayment } from '@post0/frontend/components/layout/check.payment';
import { ToolTip } from '@post0/frontend/components/layout/top.tip';
import { ShowMediaBoxModal } from '@post0/frontend/components/media/media.component';
import { ShowLinkedinCompany } from '@post0/frontend/components/launches/helpers/linkedin.component';
import { MediaSettingsLayout } from '@post0/frontend/components/launches/helpers/media.settings.component';
import { Toaster } from '@post0/react/toaster/toaster';
import { ShowPostSelector } from '@post0/frontend/components/post-url-selector/post.url.selector';
import { NewSubscription } from '@post0/frontend/components/layout/new.subscription';
import { Support } from '@post0/frontend/components/layout/support';
import { ContinueProvider } from '@post0/frontend/components/layout/continue.provider';
import { ContextWrapper } from '@post0/frontend/components/layout/user.context';
import { CopilotKit } from '@copilotkit/react-core';
import { MantineWrapper } from '@post0/react/helpers/mantine.wrapper';
import { Impersonate } from '@post0/frontend/components/layout/impersonate';
import { AnnouncementBanner } from '@post0/frontend/components/layout/announcement.banner';
import { Title } from '@post0/frontend/components/layout/title';
import { AppShell } from '@post0/frontend/components/design/app.shell';
import { LanguageComponent } from '@post0/frontend/components/layout/language.component';
import NotificationComponent from '@post0/frontend/components/notifications/notification.component';
import { OrganizationSelector } from '@post0/frontend/components/layout/organization.selector';
import { InvoicesComponent } from '@post0/frontend/components/layout/invoices.component';
import { StreakComponent } from '@post0/frontend/components/layout/streak.component';
import { PreConditionComponent } from '@post0/frontend/components/layout/pre-condition.component';
import { AttachToFeedbackIcon } from '@post0/frontend/components/new-layout/sentry.feedback.component';
import { FirstBillingComponent } from '@post0/frontend/components/billing/first.billing.component';
import { TrialTracker } from '@post0/frontend/components/layout/gtm.component';
import { setSentryUser } from '@post0/react/sentry/initialize.sentry.client';
import { setUserTimezone } from '@post0/frontend/components/layout/set.timezone';

export const LayoutComponent = ({ children }: { children: ReactNode }) => {
  const fetch = useFetch();

  const { backendUrl, billingEnabled, isGeneral } = useVariables();

  // Feedback icon component attaches Sentry feedback to a top-bar icon when DSN is present
  const searchParams = useSearchParams();
  const load = useCallback(async (path: string) => {
    return await (await fetch(path)).json();
  }, []);
  const { data: user, mutate } = useSWR('/user/self', load, {
    // set before anything renders a date in the user's timezone
    onSuccess: (data) => setUserTimezone(data?.timezoneName),
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    refreshWhenOffline: false,
    refreshWhenHidden: false,
  });

  useEffect(() => {
    setSentryUser(
      user ? { id: user.id, email: user.email, orgId: user.orgId } : null
    );
  }, [user]);

  if (!user) return null;

  return (
    <ContextWrapper user={user}>
      <CopilotKit
        credentials="include"
        runtimeUrl={backendUrl + '/copilot/chat'}
        useSingleEndpoint={true}
        showDevConsole={false}
      >
        <MantineWrapper>
          <ToolTip />
          <Toaster />
          <TrialTracker />
          <CheckPayment check={searchParams.get('check') || ''} mutate={mutate}>
            <ShowMediaBoxModal />
            <ShowLinkedinCompany />
            <MediaSettingsLayout />
            <ShowPostSelector />
            <PreConditionComponent />
            <NewSubscription />
            <ContinueProvider />
            <div className="flex flex-col min-h-screen min-w-screen text-newTextColor">
              <div>{user?.admin ? <Impersonate /> : <div />}</div>
              {user.tier === 'FREE' && isGeneral && billingEnabled ? (
                <FirstBillingComponent />
              ) : (
                <>
                  <AnnouncementBanner />
                  <Support />
                  <AppShell
                    title={<Title />}
                    utilities={{
                      streak: <StreakComponent />,
                      organization: <OrganizationSelector />,
                      invoices: <InvoicesComponent />,
                      language: <LanguageComponent />,
                      feedback: <AttachToFeedbackIcon />,
                      notifications: <NotificationComponent />,
                    }}
                  >
                    {children}
                  </AppShell>
                </>
              )}
            </div>
          </CheckPayment>
        </MantineWrapper>
      </CopilotKit>
    </ContextWrapper>
  );
};
