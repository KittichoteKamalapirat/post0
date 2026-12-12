'use client';

import { useForm, SubmitHandler, FormProvider } from 'react-hook-form';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import Link from 'next/link';
import { Button } from '@post0/react/form/button';
import { Input } from '@post0/react/form/input';
import { useMemo, useState } from 'react';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import { ForgotPasswordDto } from '@post0/nestjs-libraries/dtos/auth/forgot.password.dto';
import { useT } from '@post0/react/translation/get.transation.service.client';
type Inputs = {
  email: string;
};
export function Forgot() {
  const t = useT();
  const [loading, setLoading] = useState(false);
  const [state, setState] = useState(false);
  const resolver = useMemo(() => {
    return classValidatorResolver(ForgotPasswordDto);
  }, []);
  const form = useForm<Inputs>({
    resolver,
  });
  const fetchData = useFetch();
  const onSubmit: SubmitHandler<Inputs> = async (data) => {
    setLoading(true);
    await fetchData('/auth/forgot', {
      method: 'POST',
      body: JSON.stringify({
        ...data,
        provider: 'LOCAL',
      }),
    });
    setState(true);
    setLoading(false);
  };
  return (
    <div className="flex flex-1 flex-col">
      <FormProvider {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <div>
            <h1 className="text-[26px] font-[700] tracking-[-0.02em] mb-[24px]">
              {t('forgot_password', 'Forgot password')}
            </h1>
          </div>
          {!state ? (
            <>
              <div className="space-y-4 text-textColor">
                <Input
                  label="Email"
                  translationKey="label_email"
                  {...form.register('email')}
                  type="email"
                />
              </div>
              <div className="text-center mt-6">
                <div className="w-full flex">
                  <Button
                    type="submit"
                    className="flex-1 rounded-full !h-[46px]"
                    loading={loading}
                  >
                    {t('send_reset_link', 'Send reset link')}
                  </Button>
                </div>
                <p className="mt-2 text-sm">
                  <Link
                    href="/auth/login"
                    className="inline-flex min-h-[44px] items-center underline cursor-pointer"
                  >
                    {t('go_back_to_login', 'Go back to login')}
                  </Link>
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="text-start mt-6">
                {t(
                  'we_have_send_you_an_email_with_a_link_to_reset_your_password',
                  'We sent you an email with a link to reset your password.'
                )}
              </div>
              <p className="mt-2 text-sm">
                <Link
                  href="/auth/login"
                  className="inline-flex min-h-[44px] items-center underline cursor-pointer"
                >
                  {t('go_back_to_login', 'Go back to login')}
                </Link>
              </p>
            </>
          )}
        </form>
      </FormProvider>
    </div>
  );
}
