'use client';

import { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { HttpStatusCode } from 'axios';
import { useRouter } from 'next/navigation';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { continueProviderList } from '@post0/frontend/components/new-launch/providers/continue-provider/list';
import { platformName } from '@post0/frontend/components/new-launch/providers/high.order.provider';
import { IntegrationContext } from '@post0/frontend/components/launches/helpers/use.integration';
import { newDayjs } from '@post0/frontend/components/layout/set.timezone';
import { useVariables } from '@post0/react/helpers/variable.context';
import {
  PINTEREST_OAUTH_CHANNEL,
  PINTEREST_OAUTH_TAB_KEY,
  PinterestOAuthMessage,
} from './pinterest-oauth';

interface TwoStepState {
  integrationId: string;
  onboarding: boolean;
  pages: any[];
  returnURL?: string;
}

interface SuccessState {
  message: string;
}

// This browser did not ask for the connection: where the channel goes
interface ConfirmState {
  platform: string;
  workspace: string;
}

export const ContinueIntegration: FC<{
  provider: string;
  searchParams: any;
  logged: boolean;
}> = (props) => {
  const { provider, searchParams, logged } = props;
  const { push } = useRouter();
  const t = useT();
  const fetch = useFetch();
  const { extensionId, backendUrl } = useVariables();
  const [error, setError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [twoStepState, setTwoStepState] = useState<TwoStepState | null>(null);
  const [successState, setSuccessState] = useState<SuccessState | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Helper to handle navigation - redirects if logged or returnURL exists, otherwise shows inline
  const navigateOrShow = useCallback(
    (path: string, returnURL: string | undefined, successMessage: string) => {
      if (returnURL) {
        // If returnURL exists, always redirect to it with the path params
        const params = path.includes('?') ? path.split('?')[1] : '';
        push(params ? `${returnURL}?${params}` : returnURL);
      } else if (logged) {
        // If logged in without returnURL, use normal navigation
        push(path);
      } else {
        // If not logged in without returnURL, show success inline
        setSuccessState({ message: successMessage });
      }
    },
    [logged, push]
  );
  const modifiedParams = useMemo(() => {
    if (provider === 'mewe') {
      return {
        state: searchParams.state || '',
        code: searchParams.loginRequestToken || '',
        refresh: searchParams.refresh || '',
      };
    }
    if (provider === 'x') {
      return {
        state: searchParams.oauth_token || '',
        code: searchParams.oauth_verifier || '',
        refresh: searchParams.refresh || '',
      };
    }

    if (provider === 'tiktok-business') {
      // The TikTok Business API redirects back with `auth_code` instead of `code`
      return {
        state: searchParams.state || '',
        code: searchParams.auth_code || searchParams.code || '',
        refresh: searchParams.refresh || '',
      };
    }

    if (provider === 'vk') {
      return {
        ...searchParams,
        state: searchParams.state || '',
        code: searchParams.code + '&&&&' + searchParams.device_id,
      };
    }

    if (provider === 'mewe') {
      const hash =
        typeof window !== 'undefined' ? window.location.hash.substring(1) : '';
      const hashParams = new URLSearchParams(hash);
      return {
        state: hashParams.get('state') || searchParams.state || '',
        code: hashParams.get('loginRequestToken') || '',
        refresh: searchParams.refresh || '',
      };
    }

    return searchParams;
  }, []);

  const connect = useCallback((confirmed: boolean) => {
    (async () => {
      const timezone = String(newDayjs().utcOffset());

      // Try public endpoint first (handles both public and fallback scenarios)
      let data = await fetch(`/integrations/social-connect/${provider}`, {
        method: 'POST',
        // after the page's parameters: only the button below confirms
        body: JSON.stringify({ ...modifiedParams, timezone, confirmed }),
      });

      // If public endpoint fails with specific errors, try authenticated endpoint
      if (data.status === HttpStatusCode.BadRequest) {
        const errorData = await data.json().catch(() => ({}));
        // "Invalid connection type" means this wasn't started as a public flow
        if (
          errorData.message?.includes('Invalid connection type') ||
          errorData.message?.includes('Invalid or expired state')
        ) {
          data = await fetch(`/integrations/social-connect/${provider}`, {
            method: 'POST',
            // after the page's parameters: only the button below confirms
            body: JSON.stringify({ ...modifiedParams, timezone, confirmed }),
          });
        }
      }

      if (data.status === HttpStatusCode.PreconditionRequired) {
        const { confirm } = await data.json().catch(() => ({}));
        setConfirmState({
          platform: confirm?.platform || provider,
          workspace: confirm?.workspace || '',
        });
        return;
      }

      if (data.status === HttpStatusCode.PreconditionFailed) {
        const { returnURL } = await data.json().catch(() => ({}));
        navigateOrShow(
          `/launches?precondition=true`,
          returnURL,
          'Precondition failed'
        );
        return;
      }

      if (data.status === HttpStatusCode.NotAcceptable) {
        const { msg, returnURL } = await data.json();
        navigateOrShow(`/launches?msg=${msg}`, returnURL, msg);
        return;
      }

      if (
        data.status !== HttpStatusCode.Ok &&
        data.status !== HttpStatusCode.Created
      ) {
        const errorData = await data.json().catch(() => ({}));
        setErrorMessage(
          errorData.message || errorData.msg || 'Could not add provider'
        );
        setError(true);
        return;
      }

      const {
        inBetweenSteps,
        id,
        onboarding: resOnboarding,
        pages,
        returnURL,
        extensionToken,
      } = await data.json();
      const onboarding = resOnboarding || searchParams.onboarding === 'true';

      // Store refresh token in extension for background cookie refresh
      if (
        extensionToken &&
        extensionId &&
        typeof chrome !== 'undefined' &&
        chrome?.runtime?.sendMessage
      ) {
        try {
          chrome.runtime.sendMessage(
            extensionId,
            {
              type: 'STORE_REFRESH_TOKEN',
              provider,
              integrationId: id,
              jwt: extensionToken,
              backendUrl,
            },
            () => {
              if (chrome.runtime.lastError) {
                return;
              }
            }
          );
        } catch {
          // Silently ignore — extension may not be available
        }
      }

      // If it's a two-step provider, show the selection UI inline
      if (inBetweenSteps && !searchParams.refresh) {
        setTwoStepState({
          integrationId: id,
          onboarding,
          pages: pages || [],
          returnURL,
        });
        return;
      }

      if (provider === 'pinterest' && typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel(PINTEREST_OAUTH_CHANNEL);
        channel.postMessage({
          type: 'connected',
          state: String(modifiedParams.state || ''),
        } satisfies PinterestOAuthMessage);
        channel.close();
      }

      let isPinterestTab = false;
      if (provider === 'pinterest') {
        try {
          isPinterestTab =
            sessionStorage.getItem(PINTEREST_OAUTH_TAB_KEY) === '1';
          if (isPinterestTab)
            sessionStorage.removeItem(PINTEREST_OAUTH_TAB_KEY);
        } catch {
          // Storage can be unavailable in private browsing modes.
        }
      }
      if (isPinterestTab) {
        setSuccessState({
          message: 'Pinterest channel connected. You can close this tab.',
        });
        return;
      }

      const message = searchParams.refresh
        ? t('post0_channel_reconnected', '{{channel}} reconnected', { channel: platformName(provider) })
        : t('post0_channel_connected', '{{channel}} connected', { channel: platformName(provider) });
      navigateOrShow(
        `/launches?added=${provider}&msg=${encodeURIComponent(message)}${
          onboarding ? '&onboarding=true' : ''
        }`,
        returnURL,
        message
      );
    })();
  }, []);

  useEffect(() => {
    connect(false);
  }, []);

  const onSave = useCallback(
    async (data: any) => {
      if (!twoStepState) return;

      setIsSaving(true);

      try {
        // Use public or authenticated endpoint based on the flow
        const endpoint = logged
          ? `/integrations/provider/${twoStepState.integrationId}/connect`
          : `/integrations/public/provider/${twoStepState.integrationId}/connect`;

        const response = await fetch(endpoint, {
          method: 'POST',
          body: JSON.stringify({ ...modifiedParams, ...data }),
        });

        if (
          response.status !== HttpStatusCode.Ok &&
          response.status !== HttpStatusCode.Created
        ) {
          const errorData = await response.json().catch(() => ({}));
          setErrorMessage(
            errorData.message || 'Failed to save channel configuration'
          );
          setError(true);
          return;
        }

        navigateOrShow(
          `/launches?added=${provider}&msg=Channel Added${
            twoStepState.onboarding ? '&onboarding=true' : ''
          }`,
          twoStepState.returnURL,
          'Channel Added'
        );
      } finally {
        setIsSaving(false);
      }
    },
    [twoStepState, fetch, modifiedParams, provider, navigateOrShow]
  );

  const Provider = useMemo(() => {
    return (
      continueProviderList[provider as keyof typeof continueProviderList] ||
      null
    );
  }, [provider]);

  const providerDisplayName = useMemo(() => platformName(provider), [provider]);

  // Success state for non-logged users without returnURL
  if (successState) {
    return (
      <div className="flex flex-1 min-h-screen items-center justify-center bg-post0-canvas text-post0-ink relative overflow-hidden px-[16px]">
        <div className="relative z-10 text-center">
          <div className="w-[80px] h-[80px] mx-auto mb-[24px] rounded-full bg-green-500/20 flex items-center justify-center">
            <svg
              className="w-[40px] h-[40px] text-green-500"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                clipRule="evenodd"
              />
            </svg>
          </div>
          <div className="text-[28px] font-semibold mb-[12px]">
            {t('channel_connected', 'Channel Connected!')}
          </div>
          <div className="text-[16px] text-post0-muted max-w-[400px]">
            {successState.message ||
              t(
                'channel_connected_description',
                `Your ${providerDisplayName} channel has been successfully connected. You can close this window now.`
              )}
          </div>
        </div>
      </div>
    );
  }

  // Show the two-step selection UI
  if (twoStepState && Provider && !error) {
    return (
      <div className="flex min-h-0 w-full flex-1 overflow-y-auto bg-newBgColor px-4 py-6 text-textColor">
        <div className="m-auto w-full min-w-0 max-w-[480px] rounded-3xl border border-newBorder bg-newBgColorInner p-5 sm:p-8">
          <IntegrationContext.Provider
            value={{
              date: newDayjs(),
              value: [],
              allIntegrations: [],
              integration: {
                editor: 'normal',
                additionalSettings: '',
                display: '',
                time: [{ time: 0 }],
                id: twoStepState.integrationId,
                type: '',
                name: '',
                picture: '',
                inBetweenSteps: true,
                changeNickName: false,
                changeProfilePicture: false,
                identifier: provider,
              },
            }}
          >
            <Provider
              onSave={onSave}
              existingId={[]}
              initialData={
                provider === 'youtube' &&
                logged &&
                !twoStepState.returnURL &&
                !twoStepState.onboarding &&
                !twoStepState.pages.length
                  ? undefined
                  : twoStepState.pages
              }
              isSaving={isSaving}
            />
          </IntegrationContext.Provider>
        </div>
      </div>
    );
  }

  // The platform sent back a browser that did not ask for the connection
  if (confirmState) {
    const values = {
      platform: confirmState.platform,
      workspace: confirmState.workspace,
      interpolation: { escapeValue: false },
    };
    return (
      <div className="flex flex-1 min-h-screen items-center justify-center bg-post0-canvas text-post0-ink px-[16px]">
        <div className="w-full max-w-[420px] bg-white border border-post0-line rounded-[20px] p-[28px] flex flex-col gap-[16px] text-center">
          <h1 className="text-[22px] leading-[28px] font-[600] tracking-[-0.01em]">
            {t(
              'connect_confirm_title',
              'Connect your {{platform}} to the Post0 workspace "{{workspace}}"?',
              values
            )}
          </h1>
          <p className="text-[14px] leading-[20px] text-post0-muted">
            {t(
              'connect_confirm_workspace',
              'Whoever manages the workspace "{{workspace}}" will be able to schedule and publish posts from your {{platform}} account.',
              values
            )}
          </p>
          <p className="text-[14px] leading-[20px] text-post0-muted">
            {t(
              'connect_confirm_trust',
              'Only continue if you started this connection yourself, or you trust whoever sent you the link.'
            )}
          </p>
          <button
            onClick={() => {
              setConfirmState(null);
              connect(true);
            }}
            className="w-full h-[44px] rounded-full bg-black text-white text-[15px] font-[600] flex items-center justify-center"
          >
            {t('connect_confirm_continue', 'Yes, connect my account')}
          </button>
          <p className="text-[12px] leading-[16px] text-post0-muted">
            {t(
              'connect_confirm_close',
              'Not what you expected? Close this page and nothing will be connected.'
            )}
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-1 min-h-screen items-center justify-center bg-post0-canvas text-post0-ink px-[16px]">
        <div className="w-full max-w-[420px] bg-white border border-post0-line rounded-[20px] p-[28px] flex flex-col items-center gap-[12px] text-center">
          <div className="w-[48px] h-[48px] rounded-full bg-[rgba(209,51,61,0.08)] text-post0-accent flex items-center justify-center">
            <svg
              className="w-[22px] h-[22px]"
              fill="currentColor"
              viewBox="0 0 20 20"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                clipRule="evenodd"
              />
            </svg>
          </div>
          <h1 className="text-[22px] leading-[28px] font-[600] tracking-[-0.01em]">
            {t('could_not_connect_channel', "We couldn't connect your channel")}
          </h1>
          <p className="text-[14px] leading-[20px] text-post0-muted">
            {errorMessage && errorMessage !== 'Could not add provider'
              ? errorMessage
              : t(
                  'could_not_connect_channel_body',
                  'Something went wrong while connecting. Try again, or pick another account.'
                )}
          </p>
          {logged ? (
            <div className="flex flex-col gap-[8px] w-full mt-[8px]">
              <a
                href="/channels"
                className="h-[44px] rounded-full bg-black text-white text-[15px] font-[600] flex items-center justify-center"
              >
                {t('try_again', 'Try again')}
              </a>
              <a
                href="/launches"
                className="h-[44px] rounded-full text-[15px] font-[600] flex items-center justify-center hover:bg-post0-hover"
              >
                {t('back_to_calendar', 'Back to calendar')}
              </a>
            </div>
          ) : (
            <a
              href="/auth/login"
              className="mt-[8px] w-full h-[44px] rounded-full bg-black text-white text-[15px] font-[600] flex items-center justify-center"
            >
              {t('sign_in', 'Sign in')}
            </a>
          )}
        </div>
      </div>
    );
  }

  // Loading state
  return (
    <div className="flex flex-1 min-h-screen items-center justify-center bg-post0-canvas text-post0-ink relative overflow-hidden px-[16px]">
      <div className="relative z-10 text-center">
        <div className="text-[28px] font-semibold mb-[12px]">
          {t('adding_channel', 'Adding Channel')}
        </div>
        <div className="text-[16px] text-post0-muted">
          {t('please_wait', 'Please wait while we connect your account...')}
        </div>
        {/* Loading spinner */}
        <div className="mt-[32px] flex justify-center">
          <div className="w-[48px] h-[48px] border-[3px] border-btnPrimary border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    </div>
  );
};
