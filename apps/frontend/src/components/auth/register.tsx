'use client';

import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import Link from 'next/link';
import { Button } from '@post0/react/form/button';
import { Input } from '@post0/react/form/input';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import { CreateOrgUserDto } from '@post0/nestjs-libraries/dtos/auth/create.org.user.dto';
import { GithubProvider } from '@post0/frontend/components/auth/providers/github.provider';
import { useRouter, useSearchParams } from 'next/navigation';
import { LoadingComponent } from '@post0/frontend/components/layout/loading';
import { GoogleProvider } from '@post0/frontend/components/auth/providers/google.provider';
import { AppleProvider } from '@post0/frontend/components/auth/providers/apple.provider';
import { OauthProvider } from '@post0/frontend/components/auth/providers/oauth.provider';
import { useFireEvents } from '@post0/helpers/utils/use.fire.events';
import { useVariables } from '@post0/react/helpers/variable.context';
import { useTrack } from '@post0/react/helpers/use.track';
import { TrackEnum } from '@post0/nestjs-libraries/user/track.enum';
import { FarcasterProvider } from '@post0/frontend/components/auth/providers/farcaster.provider';
import dynamic from 'next/dynamic';
import { WalletUiProvider } from '@post0/frontend/components/auth/providers/placeholder/wallet.ui.provider';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import useCookie from 'react-use-cookie';
import {
  forgetReferral,
  useAttribution,
} from '@post0/frontend/components/auth/attribution.component';
const WalletProvider = dynamic(
  () => import('@post0/frontend/components/auth/providers/wallet.provider'),
  {
    ssr: false,
    loading: () => <WalletUiProvider />,
  }
);
// The name every new organization gets when none is given, as the backend uses
// for sign-ups from the iPhone app.
const DEFAULT_WORKSPACE_NAME = 'My workspace';
type Inputs = {
  email: string;
  password: string;
  company: string;
  providerToken: string;
  provider: string;
};
export function Register() {
  const getQuery = useSearchParams();
  const fetch = useFetch();
  const [provider] = useState(getQuery?.get('provider')?.toUpperCase());
  const [code, setCode] = useState(getQuery?.get('code') || '');
  const [state] = useState(getQuery?.get('state') || '');
  const [show, setShow] = useState(false);
  const [failed, setFailed] = useState(false);
  const toaster = useToaster();
  const t = useT();
  useEffect(() => {
    if (provider && code) {
      load();
    }
  }, []);
  const load = useCallback(async () => {
    const response = await fetch(
      `/auth/oauth/${provider?.toUpperCase() || 'LOCAL'}/exists`,
      {
        method: 'POST',
        body: JSON.stringify({
          code,
          state,
        }),
      }
    ).catch(() => null);
    // a sign-in code works once, so reloading or going back can't finish it
    if (!response?.ok) {
      toaster.show(
        t(
          'sign_in_did_not_finish',
          "The sign-in didn't finish. Please try again."
        ),
        'warning'
      );
      setFailed(true);
      return;
    }
    const { token } = await response.json();
    if (token) {
      setCode(token);
      setShow(true);
    }
  }, [provider, code]);
  if ((failed && !show) || (!code && !provider)) {
    return <RegisterAfter token="" provider="LOCAL" />;
  }
  if (!show) {
    return <LoadingComponent />;
  }
  return (
    <RegisterAfter token={code} provider={provider?.toUpperCase() || 'LOCAL'} />
  );
}
function getHelpfulReasonForRegistrationFailure(httpCode: number) {
  switch (httpCode) {
    case 400:
      return 'Email already exists';
    case 404:
      return 'Your browser got a 404 when trying to contact the API, the most likely reasons for this are the NEXT_PUBLIC_BACKEND_URL is set incorrectly, or the backend is not running.';
  }
  return 'Unhandled error: ' + httpCode;
}
export function RegisterAfter({
  token,
  provider,
}: {
  token: string;
  provider: string;
}) {
  const t = useT();
  const {
    isGeneral,
    genericOauth,
    neynarClientId,
    appleClientId,
    billingEnabled,
  } = useVariables();
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const fireEvents = useFireEvents();
  const track = useTrack();
  const [datafast_visitor_id] = useCookie('datafast_visitor_id');
  const getAttribution = useAttribution();
  const isAfterProvider = useMemo(() => {
    return !!token && !!provider;
  }, [token, provider]);
  const resolver = useMemo(() => {
    const validate = classValidatorResolver(CreateOrgUserDto);
    // The workspace name is optional here, but the API wants one, so a blank
    // field is checked (and sent) as the default name.
    const resolve: typeof validate = (values, context, options) =>
      validate(
        {
          ...values,
          company: values.company?.trim() || DEFAULT_WORKSPACE_NAME,
        },
        context,
        options
      );
    return resolve;
  }, []);
  const form = useForm<Inputs>({
    resolver,
    defaultValues: {
      providerToken: token,
      provider: provider,
    },
  });
  const fetchData = useFetch();
  const onSubmit: SubmitHandler<Inputs> = async (data) => {
    setLoading(true);
    await fetchData('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        ...data,
        company: data.company?.trim() || DEFAULT_WORKSPACE_NAME,
        datafast_visitor_id,
        attribution: getAttribution(),
      }),
    })
      .then(async (response) => {
        setLoading(false);
        if (response.status === 200) {
          forgetReferral();
          fireEvents('register');
          return track(TrackEnum.CompleteRegistration).then(() => {
            if (response.headers.get('activate') === 'true') {
              router.push('/auth/activate');
            } else {
              router.push('/auth/login');
            }
          });
        } else {
          form.setError('email', {
            message: await response.text(),
          });
        }
      })
      .catch((e) => {
        form.setError('email', {
          message:
            'General error: ' +
            e.toString() +
            '. Please check your browser console.',
        });
      });
  };
  return (
    <FormProvider {...form}>
      <form className="flex-1 flex" onSubmit={form.handleSubmit(onSubmit)}>
        <div className="flex flex-col flex-1">
          <h1 className="text-[26px] font-[700] tracking-[-0.02em]">
            {t('create_your_account', 'Create your account')}
          </h1>
          <p className="mt-[6px] mb-[24px] text-[14px] text-post0-muted">
            {t(
              'start_posting_everywhere',
              'Post one video everywhere, starting today.'
            )}
          </p>
          <div className="flex flex-col text-[14px]">
            {!isAfterProvider &&
              (!isGeneral ? (
                <GithubProvider />
              ) : (
                <div className="flex flex-col gap-[10px]">
                  {genericOauth && isGeneral ? (
                    <OauthProvider />
                  ) : (
                    <GoogleProvider />
                  )}
                  {!!appleClientId && <AppleProvider />}
                  {!!neynarClientId && <FarcasterProvider />}
                  {billingEnabled && <WalletProvider />}
                </div>
              ))}
            {!isAfterProvider && (
              <div className="my-[20px] flex items-center gap-[12px] text-[12px] text-post0-muted">
                <div className="flex-1 h-[1px] bg-post0-hair" />
                {t('or', 'or')}
                <div className="flex-1 h-[1px] bg-post0-hair" />
              </div>
            )}
            <div className="flex flex-col gap-[12px]">
              <div className="text-textColor">
                {!isAfterProvider && (
                  <>
                    <Input
                      label="Email"
                      translationKey="label_email"
                      {...form.register('email')}
                      type="email"
                    />
                    <Input
                      label="Password"
                      translationKey="label_password"
                      {...form.register('password')}
                      autoComplete="off"
                      type="password"
                    />
                  </>
                )}
                <Input
                  label="Workspace name (optional)"
                  translationKey="workspace_name_optional"
                  {...form.register('company')}
                  autoComplete="off"
                  type="text"
                  placeholder={t('my_workspace', DEFAULT_WORKSPACE_NAME)}
                />
              </div>
              <div className="text-[12px] text-post0-muted">
                {t(
                  'by_registering_you_agree_to_our',
                  'By registering you agree to our'
                )}
                &nbsp;
                <a
                  href="/terms"
                  target="_blank"
                  className="underline hover:font-bold"
                  rel="noopener noreferrer"
                >
                  {t('terms_of_service', 'Terms of Service')}
                </a>
                &nbsp;
                {t('and', 'and')}&nbsp;
                <a
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:font-bold"
                >
                  {t('privacy_policy', 'Privacy Policy')}
                </a>
                &nbsp;
              </div>
              <div className="text-center mt-6">
                <div className="w-full flex">
                  <Button
                    type="submit"
                    className="flex-1 rounded-full !h-[46px]"
                    loading={loading}
                  >
                    {t('create_account', 'Create account')}
                  </Button>
                </div>
                <p className="mt-[8px] flex items-center justify-center text-[13px] text-post0-muted">
                  {t('already_have_an_account', 'Already have an account?')}
                  &nbsp;
                  <Link
                    href="/auth/login"
                    className="inline-flex min-h-[44px] items-center font-[600] text-post0-ink"
                  >
                    {t('sign_in_1', 'Sign in')}
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </form>
    </FormProvider>
  );
}
