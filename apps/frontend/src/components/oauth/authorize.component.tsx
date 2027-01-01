'use client';

import { FC, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { CUSTOMER_BRAND_NAME } from '@post0/helpers/configuration/brand.config';
import { LAUNCHPAD_NAME } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import useSWR from 'swr';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';

type OAuthAppInfo = {
  app: {
    name: string;
    description?: string;
    picture?: { path?: string };
    dynamic?: boolean;
    redirectHost?: string;
    launchpad?: boolean;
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
  <div className="flex items-center gap-[10px] text-[20px] font-[700] tracking-[-0.01em] text-post0-ink">
    <img
      src="/logo.svg"
      width={32}
      height={32}
      alt=""
      className="h-[32px] w-[32px]"
    />
    {CUSTOMER_BRAND_NAME}
  </div>
);

const authorizeButton = 'flex-1 inline-flex h-[44px] px-[20px] text-[14px]';
const primaryPillClassName = `${authorizeButton} ${pillPrimaryClassName}`;
const outlinePillClassName = `${authorizeButton} ${pillOutlineClassName}`;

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
    <div className="relative flex min-h-screen flex-1 items-center justify-center px-[16px] py-[32px] text-post0-ink">
      <div className="mx-auto flex w-full max-w-[480px] flex-col items-center gap-[28px]">
        <Post0Logo />

        <div className="flex w-full flex-col gap-[24px] rounded-[12px] border border-post0-line bg-white p-[28px] mobile:p-[20px]">
          {loading ? (
            <div className="flex flex-col items-center gap-[24px] text-post0-muted">
              <div>Please wait...</div>
              <div className="h-[32px] w-[32px] animate-spin rounded-full border-[3px] border-post0-ink border-t-transparent" />
            </div>
          ) : error && !appInfo ? (
            <div className="flex flex-col items-center gap-[16px] text-center">
              <h1 className="text-[22px] font-[600]">Authorization error</h1>
              <p className="text-[14px] text-post0-muted">{error}</p>
              <a
                href="/"
                className={`${primaryPillClassName} flex-none self-stretch`}
              >
                Back to {CUSTOMER_BRAND_NAME}
              </a>
            </div>
          ) : appInfo ? (
            <>
              <div className="flex flex-col items-center gap-[16px]">
                <img
                  src={appInfo.app.picture?.path || '/post0/logo.svg'}
                  alt={appInfo.app.name || CUSTOMER_BRAND_NAME}
                  className="h-[56px] w-[56px] rounded-full border border-post0-hair object-cover"
                />
                <h1 className="text-center text-[22px] font-[600]">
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

              <div className="border-t border-post0-hair pt-[16px]">
                <p className="mb-[12px] text-[14px] text-post0-muted">
                  {appInfo.app.launchpad ? (
                    <>
                      This application is requesting access to {LAUNCHPAD_NAME},
                      which uses your {CUSTOMER_BRAND_NAME} account. It will be
                      able to:
                    </>
                  ) : (
                    <>
                      This application is requesting access to your{' '}
                      {CUSTOMER_BRAND_NAME} account. It will be able to:
                    </>
                  )}
                </p>
                <ul className="list-inside list-disc space-y-[4px] text-[14px]">
                  {(appInfo.app.launchpad
                    ? [
                        'See your launches and the name of your workspace',
                        `Launch products on ${LAUNCHPAD_NAME} on your behalf`,
                        'Take your launches off the site',
                      ]
                    : [
                        'Access your connected channels',
                        'Upload media to your workspace',
                        'Create and schedule posts on your behalf',
                      ]
                  ).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                {appInfo.app.launchpad && (
                  <p className="mt-[12px] text-[14px] text-post0-muted">
                    It cannot see or post to your connected channels.
                  </p>
                )}
              </div>

              {error && <p className="text-[14px] text-red-600">{error}</p>}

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
                    <div className="rounded-[8px] bg-red-50 px-[16px] py-[12px] text-center text-[13px] text-red-600">
                      {accountError instanceof Error
                        ? accountError.message
                        : 'Failed to load the signed-in Post0 account.'}
                    </div>
                  )}
                  <div className="flex gap-[12px]">
                    <button
                      onClick={() => handleAction('approve')}
                      disabled={submitting || !account}
                      className={primaryPillClassName}
                    >
                      Authorize
                    </button>
                    <button
                      onClick={() => handleAction('deny')}
                      disabled={submitting}
                      className={outlinePillClassName}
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
                  className={`${primaryPillClassName} flex-none`}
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
