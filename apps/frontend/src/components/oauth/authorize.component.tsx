'use client';

import { FC, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { CUSTOMER_BRAND_NAME } from '@gitroom/helpers/configuration/brand.config';
import useSWR from 'swr';

type OAuthAppInfo = {
  app: {
    name: string;
    description?: string;
    picture?: { path?: string };
    dynamic?: boolean;
    redirectHost?: string;
  };
};

type Post0AuthorizationAccount = {
  email: string;
  workspaceName: string;
};

const useOAuthAuthorizationAccount = (logged: boolean) => {
  const fetch = useFetch();
  return useSWR<Post0AuthorizationAccount>(
    logged ? '/oauth/account' : null,
    async () => {
      const response = await fetch('/oauth/account');
      if (!response.ok) {
        throw new Error('Failed to load the signed-in Post0 account.');
      }
      return response.json();
    },
    { revalidateOnFocus: false }
  );
};

const Post0Logo = () => (
  <img
    src="/post0/logo.svg"
    width={72}
    height={72}
    alt={`${CUSTOMER_BRAND_NAME} logo`}
    className="h-[72px] w-[72px]"
  />
);

export const OAuthAuthorize: FC<{ logged: boolean }> = ({ logged }) => {
  const searchParams = useSearchParams();
  const fetch = useFetch();
  const {
    data: account,
    error: accountError,
    isLoading: accountLoading,
  } = useOAuthAuthorizationAccount(logged);
  const [appInfo, setAppInfo] = useState<OAuthAppInfo>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const clientId = searchParams.get('client_id');
  const responseType = searchParams.get('response_type');
  const state = searchParams.get('state');
  const redirectUri = searchParams.get('redirect_uri');
  const codeChallenge = searchParams.get('code_challenge');
  const codeChallengeMethod = searchParams.get('code_challenge_method');
  const resource = searchParams.get('resource');
  const scope = searchParams.get('scope');

  useEffect(() => {
    if (
      !clientId ||
      responseType !== 'code' ||
      !redirectUri ||
      !codeChallenge ||
      codeChallengeMethod !== 'S256'
    ) {
      setError('This authorization request is incomplete or invalid.');
      setLoading(false);
      return;
    }

    const params = new URLSearchParams({
      client_id: clientId,
      response_type: responseType,
      redirect_uri: redirectUri,
      code_challenge: codeChallenge,
      code_challenge_method: codeChallengeMethod,
      // RFC 8707; MCP clients send it, the backend defaults it for
      // self-registered clients that do not
      ...(resource ? { resource } : {}),
      ...(state ? { state } : {}),
      ...(scope ? { scope } : {}),
    });

    fetch(`/oauth/authorize?${params}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(
            data.error_description || data.message || 'Invalid OAuth request'
          );
        }
        setAppInfo(data);
      })
      .catch((reason) => {
        setError(
          reason instanceof Error
            ? reason.message
            : 'Failed to validate OAuth request'
        );
      })
      .finally(() => setLoading(false));
  }, [
    clientId,
    responseType,
    redirectUri,
    codeChallenge,
    codeChallengeMethod,
    resource,
    scope,
    state,
    fetch,
  ]);

  const handleAction = useCallback(
    async (action: 'approve' | 'deny') => {
      setSubmitting(true);
      setError('');
      try {
        const response = await fetch('/oauth/authorize', {
          method: 'POST',
          body: JSON.stringify({
            client_id: clientId,
            redirect_uri: redirectUri,
            code_challenge: codeChallenge,
            code_challenge_method: codeChallengeMethod,
            ...(resource ? { resource } : {}),
            scope,
            state,
            action,
          }),
        });
        const result = await response.json();
        if (!response.ok || !result.redirect) {
          throw new Error(
            result.error_description ||
              result.message ||
              'Failed to process authorization'
          );
        }
        window.location.href = result.redirect;
      } catch (reason) {
        setError(
          reason instanceof Error
            ? reason.message
            : 'Failed to process authorization'
        );
        setSubmitting(false);
      }
    },
    [
      clientId,
      redirectUri,
      codeChallenge,
      codeChallengeMethod,
      resource,
      scope,
      state,
      fetch,
    ]
  );

  const signIn = useCallback(() => {
    window.location.href = `/auth/login?returnUrl=${encodeURIComponent(
      window.location.href
    )}`;
  }, []);

  const switchAccount = useCallback(() => {
    const params = new URLSearchParams({
      returnUrl: window.location.href,
      switchAccount: '1',
    });
    window.location.href = `/auth/logout?${params.toString()}`;
  }, []);

  return (
    <div className="relative flex min-h-screen flex-1 items-center justify-center overflow-hidden px-[20px] text-post0-ink">
      <div className="absolute inset-0 opacity-30">
        <div className="absolute left-[10%] top-[20%] h-[300px] w-[300px] rounded-full bg-btnPrimary blur-[120px]" />
        <div className="absolute bottom-[20%] right-[10%] h-[250px] w-[250px] rounded-full bg-newTableTextFocused blur-[120px]" />
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-[500px] flex-col items-center gap-[32px]">
        <Post0Logo />

        <div className="flex w-full flex-col gap-[24px] rounded-[16px] bg-newBgColorInner border border-post0-hair p-[32px]">
          {loading ? (
            <div className="flex flex-col items-center gap-[24px] text-post0-muted">
              <div>Please wait...</div>
              <div className="h-[48px] w-[48px] animate-spin rounded-full border-[3px] border-btnPrimary border-t-transparent" />
            </div>
          ) : error && !appInfo ? (
            <div className="text-center">
              <h1 className="mb-[12px] text-[28px] font-semibold">
                Authorization Error
              </h1>
              <p className="text-[16px] text-post0-muted">{error}</p>
            </div>
          ) : appInfo ? (
            <>
              <div className="flex flex-col items-center gap-[16px]">
                <img
                  src={appInfo.app.picture?.path || '/post0/logo.svg'}
                  alt={appInfo.app.name || CUSTOMER_BRAND_NAME}
                  className="h-[64px] w-[64px] rounded-full object-cover"
                />
                <h1 className="text-center text-[24px] font-semibold">
                  {appInfo.app.name || CUSTOMER_BRAND_NAME}
                </h1>
                {appInfo.app.description && (
                  <p className="text-center text-[14px] text-post0-muted">
                    {appInfo.app.description}
                  </p>
                )}
                {appInfo.app.dynamic && (
                  <p className="rounded-[8px] bg-post0-fill px-[12px] py-[8px] text-center text-[13px] text-post0-muted">
                    This app registered itself and is not verified by{' '}
                    {CUSTOMER_BRAND_NAME}. If you approve, you will be sent to{' '}
                    <span className="font-semibold text-post0-ink">
                      {appInfo.app.redirectHost}
                    </span>
                    . Only continue if you started this connection.
                  </p>
                )}
              </div>

              <div className="border-t border-[#2A2929] pt-[16px]">
                <p className="mb-[12px] text-[14px] text-post0-muted">
                  This application is requesting access to your{' '}
                  {CUSTOMER_BRAND_NAME} account. It will be able to:
                </p>
                <ul className="list-inside list-disc space-y-[4px] text-[14px]">
                  <li>Access your connected channels</li>
                  <li>Upload media to your workspace</li>
                  <li>Create and schedule posts on your behalf</li>
                </ul>
              </div>

              {error && <p className="text-[14px] text-red-400">{error}</p>}

              {logged ? (
                <div className="flex flex-col gap-[12px]">
                  {accountLoading ? (
                    <div className="rounded-[8px] bg-post0-fill px-[16px] py-[12px] text-center text-[13px] text-post0-muted">
                      Loading your Post0 account...
                    </div>
                  ) : account ? (
                    <div className="rounded-[8px] bg-post0-fill px-[16px] py-[12px] text-center">
                      <div className="text-[14px] font-semibold">
                        {account.workspaceName}
                      </div>
                      <div className="mt-[2px] text-[13px] text-post0-muted">
                        {account.email}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-[8px] bg-red-500/10 px-[16px] py-[12px] text-center text-[13px] text-red-300">
                      {accountError instanceof Error
                        ? accountError.message
                        : 'Failed to load the signed-in Post0 account.'}
                    </div>
                  )}
                  <div className="flex gap-[12px]">
                    <button
                      onClick={() => handleAction('approve')}
                      disabled={submitting || !account}
                      className="flex-1 rounded-full bg-btnPrimary px-[16px] py-[10px] text-[14px] font-semibold transition-colors hover:bg-[#7B3FF2] disabled:opacity-50"
                    >
                      Authorize
                    </button>
                    <button
                      onClick={() => handleAction('deny')}
                      disabled={submitting}
                      className="flex-1 rounded-[8px] bg-[#2A2929] px-[16px] py-[10px] text-[14px] font-semibold transition-colors hover:bg-[#3A3939] disabled:opacity-50"
                    >
                      Deny
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={switchAccount}
                    disabled={submitting}
                    className="text-[13px] text-post0-muted underline underline-offset-4 transition-colors hover:text-post0-ink disabled:opacity-50"
                  >
                    Not you? Sign in with another {CUSTOMER_BRAND_NAME} account
                  </button>
                </div>
              ) : (
                <button
                  onClick={signIn}
                  className="rounded-full bg-btnPrimary px-[16px] py-[10px] text-[14px] font-semibold transition-colors hover:bg-[#7B3FF2]"
                >
                  Sign in to {CUSTOMER_BRAND_NAME}
                </button>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
