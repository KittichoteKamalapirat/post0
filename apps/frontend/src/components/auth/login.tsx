'use client';

import { useForm, SubmitHandler, FormProvider } from 'react-hook-form';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import Link from 'next/link';
import { Button } from '@post0/react/form/button';
import { Input } from '@post0/react/form/input';
import { useMemo, useState } from 'react';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import { LoginUserDto } from '@post0/nestjs-libraries/dtos/auth/login.user.dto';
import { GithubProvider } from '@post0/frontend/components/auth/providers/github.provider';
import { OauthProvider } from '@post0/frontend/components/auth/providers/oauth.provider';
import { GoogleProvider } from '@post0/frontend/components/auth/providers/google.provider';
import { AppleProvider } from '@post0/frontend/components/auth/providers/apple.provider';
import { useVariables } from '@post0/react/helpers/variable.context';
import { FarcasterProvider } from '@post0/frontend/components/auth/providers/farcaster.provider';
import WalletProvider from '@post0/frontend/components/auth/providers/wallet.provider';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { TermsNotice } from '@post0/frontend/components/auth/terms.notice';
type Inputs = {
  email: string;
  password: string;
  providerToken: '';
  provider: 'LOCAL';
};
export function Login() {
  const t = useT();
  const [loading, setLoading] = useState(false);
  const [notActivated, setNotActivated] = useState(false);
  const {
    isGeneral,
    neynarClientId,
    appleClientId,
    billingEnabled,
    genericOauth,
  } = useVariables();
  const resolver = useMemo(() => {
    return classValidatorResolver(LoginUserDto);
  }, []);
  const form = useForm<Inputs>({
    resolver,
    defaultValues: {
      providerToken: '',
      provider: 'LOCAL',
    },
  });
  const fetchData = useFetch();
  const onSubmit: SubmitHandler<Inputs> = async (data) => {
    setLoading(true);
    setNotActivated(false);
    let login: Response;
    try {
      login = await fetchData('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          ...data,
          provider: 'LOCAL',
        }),
      });
    } catch {
      form.setError('email', {
        message: t(
          'login_network_error',
          "We couldn't reach Post0. Check your connection and try again."
        ),
      });
      setLoading(false);
      return;
    }
    if (login.status === 400) {
      const errorMessage = await login.text();
      if (errorMessage === 'User is not activated') {
        setNotActivated(true);
      } else {
        form.setError('email', {
          message: errorMessage,
        });
      }
      setLoading(false);
      return;
    }
    if (!login.ok) {
      form.setError('email', {
        message:
          login.status === 429
            ? t(
                'login_too_many_attempts',
                'Too many sign-in attempts. Wait a few minutes and try again.'
              )
            : t('login_failed_try_again', "We couldn't sign you in. Please try again."),
      });
      setLoading(false);
    }
  };
  return (
    <FormProvider {...form}>
      <form className="flex-1 flex" onSubmit={form.handleSubmit(onSubmit)}>
        <div className="flex flex-col flex-1">
          <h1 className="text-[26px] font-[700] tracking-[-0.02em]">
            {t('welcome_back', 'Welcome back')}
          </h1>
          <p className="mt-[6px] mb-[24px] text-[14px] text-post0-muted">
            {t('sign_in_to_plan', 'Sign in to plan and publish your posts.')}
          </p>
          <div className="flex flex-col">
            {isGeneral && genericOauth ? (
              <OauthProvider />
            ) : !isGeneral ? (
              <GithubProvider />
            ) : (
              <div className="flex flex-col gap-[10px]">
                <GoogleProvider />
                {!!appleClientId && <AppleProvider />}
                {!!neynarClientId && <FarcasterProvider />}
                {billingEnabled && <WalletProvider />}
              </div>
            )}
            <div className="my-[20px] flex items-center gap-[12px] text-[12px] text-post0-muted">
              <div className="flex-1 h-[1px] bg-post0-hair" />
              {t('or', 'or')}
              <div className="flex-1 h-[1px] bg-post0-hair" />
            </div>
            <div className="flex flex-col gap-[12px]">
              <div className="text-textColor">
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
              </div>
              {notActivated && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-[10px] p-4 mb-4">
                  <p className="text-amber-400 text-sm mb-2">
                    {t(
                      'account_not_activated',
                      'Your account is not activated yet. Please check your email for the activation link.'
                    )}
                  </p>
                  <Link
                    href="/auth/activate"
                    className="text-amber-400 underline hover:font-bold text-sm"
                  >
                    {t('resend_activation_email', 'Resend Activation Email')}
                  </Link>
                </div>
              )}
              <TermsNotice />
              <div className="text-center mt-[8px]">
                <div className="w-full flex">
                  <Button
                    type="submit"
                    className="flex-1 rounded-full !h-[46px]"
                    loading={loading}
                  >
                    {t('sign_in_1', 'Sign in')}
                  </Button>
                </div>
                <p className="mt-[8px] flex items-center justify-center text-[13px] text-post0-muted">
                  {t('new_here', 'New here?')}&nbsp;
                  <Link
                    href="/auth"
                    className="inline-flex min-h-[44px] items-center font-[600] text-post0-ink"
                  >
                    {t('create_an_account', 'Create an account')}
                  </Link>
                </p>
                <p className="text-[13px]">
                  <Link
                    href="/auth/forgot"
                    className="inline-flex min-h-[44px] items-center text-post0-muted hover:text-post0-ink"
                  >
                    {t('forgot_password', 'Forgot password')}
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
