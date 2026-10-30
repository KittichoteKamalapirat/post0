'use client';

import { FC, InputHTMLAttributes, forwardRef } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { useFormContext } from 'react-hook-form';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { LoginViewProps } from '@gitroom/frontend/components/design/types';
import {
  GroupedCard,
  Hairline,
  Headline,
  Lede,
} from '@gitroom/frontend/components/design/primitives';

const FieldRow = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { label: string }
>(({ label, ...props }, ref) => (
  <label className="flex items-center h-[56px] px-[16px] gap-[12px] cursor-text">
    <span className="w-[84px] shrink-0 text-[15px] font-[500] text-[var(--post0-ink)]">
      {label}
    </span>
    <input
      ref={ref}
      {...props}
      className="flex-1 min-w-0 h-full bg-transparent outline-none text-[15px] text-[var(--post0-ink)] placeholder:text-[var(--post0-placeholder)]"
    />
  </label>
));
FieldRow.displayName = 'FieldRow';

export const LoginView: FC<LoginViewProps> = ({
  providers,
  loading,
  notActivated,
}) => {
  const t = useT();
  const {
    register,
    formState: { errors },
  } = useFormContext();
  const error = (errors.email?.message || errors.password?.message) as
    | string
    | undefined;

  return (
    <div className="flex flex-col flex-1 w-full text-[var(--post0-ink)]">
      <Headline>{t('sign_in_welcome', 'Welcome back')}</Headline>
      <Lede className="mt-[10px]">
        {t('sign_in_lede', 'Sign in to plan and publish your posts.')}
      </Lede>

      <div className="mt-[32px]">{providers}</div>

      <div className="flex items-center gap-[12px] my-[20px] text-[13px] text-[var(--post0-muted)]">
        <div className="flex-1 h-px bg-[var(--post0-hair)]" />
        <span className="lowercase">{t('or', 'or')}</span>
        <div className="flex-1 h-px bg-[var(--post0-hair)]" />
      </div>

      <GroupedCard>
        <FieldRow
          label={t('label_email', 'Email')}
          type="email"
          autoComplete="email"
          placeholder={t('sign_in_email_placeholder', 'you@example.com')}
          {...register('email')}
        />
        <Hairline />
        <FieldRow
          label={t('label_password', 'Password')}
          type="password"
          autoComplete="current-password"
          placeholder={t('sign_in_password_placeholder', 'Required')}
          {...register('password')}
        />
      </GroupedCard>

      {!!error && (
        <p
          role="alert"
          className="mt-[10px] px-[16px] text-[13px] text-[var(--post0-accent)]"
        >
          {error}
        </p>
      )}

      {notActivated && (
        <div className="mt-[16px] rounded-[16px] bg-[var(--post0-fill)] px-[16px] py-[14px] text-[14px] leading-[1.45]">
          <p>
            {t(
              'account_not_activated',
              'Your account is not activated yet. Please check your email for the activation link.'
            )}
          </p>
          <Link
            href="/auth/activate"
            className="inline-block mt-[6px] font-[600] underline underline-offset-2"
          >
            {t('resend_activation_email', 'Resend Activation Email')}
          </Link>
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className={clsx(
          'mt-[28px] relative h-[56px] w-full rounded-full bg-black text-white text-[17px] font-[600] flex items-center justify-center transition-opacity',
          loading ? 'opacity-70 cursor-default' : 'hover:opacity-90'
        )}
      >
        <span className={clsx(loading && 'invisible')}>
          {t('sign_in_1', 'Sign in')}
        </span>
        {loading && (
          <span className="absolute w-[20px] h-[20px] rounded-full border-2 border-white/40 border-t-white animate-spin" />
        )}
      </button>

      <div className="mt-[20px] flex items-center justify-between text-[14px] text-[var(--post0-muted)]">
        <Link href="/auth/forgot" className="hover:text-[var(--post0-ink)]">
          {t('sign_in_forgot_password', 'Forgot password?')}
        </Link>
        <span>
          {t('sign_in_new_here', 'New here?')}{' '}
          <Link
            href="/auth"
            className="font-[600] text-[var(--post0-ink)] hover:underline underline-offset-2"
          >
            {t('sign_in_create_account', 'Create an account')}
          </Link>
        </span>
      </div>
    </div>
  );
};
