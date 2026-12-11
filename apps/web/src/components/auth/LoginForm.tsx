'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginRequest } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useRouter } from '../../i18n/navigation';
import { ApiRequestError, authApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { authFieldErrorText } from '../../lib/form-errors';
import type { Translate } from '../../lib/format';
import { ErrorBox } from '../ui';
import AuthCard from './AuthCard';
import Field, { SubmitButton } from './Field';
import { useRedirectIfSignedIn } from './useRedirectIfSignedIn';

export function safeNext(next: string | undefined): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
}

export default function LoginForm({ next }: { next?: string }) {
  const t = useTranslations() as Translate;
  const router = useRouter();
  const { signIn } = useAuth();
  const target = safeNext(next);
  useRedirectIfSignedIn(target);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [resent, setResent] = useState(false);
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<LoginRequest>({ resolver: zodResolver(loginSchema) });

  const messageFor = (code: string) =>
    ({
      invalid_credentials: t('Auth.errors.invalidCredentials'),
      email_not_verified: t('Auth.errors.notVerified'),
      account_locked: t('Auth.errors.locked'),
      rate_limited: t('Auth.errors.rateLimited'),
    })[code] ?? t('Auth.errors.generic');

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setError(null);
    try {
      const user = await signIn(email, password);
      router.replace(user.onboarded ? target : '/onboarding');
    } catch (e) {
      const code = e instanceof ApiRequestError ? e.code : 'generic';
      setError({ code, message: messageFor(code) });
    }
  });

  return (
    <AuthCard
      title={t('Auth.login.title')}
      subtitle={t('Auth.login.subtitle')}
      footer={
        <>
          {t('Auth.login.noAccount')}{' '}
          <Link href="/register" className="font-semibold text-brand">
            {t('Auth.login.register')}
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-3">
        <Field
          label={t('Auth.email')}
          type="email"
          autoComplete="email"
          error={authFieldErrorText(t, errors.email, 'email')}
          {...register('email')}
        />
        <Field
          label={t('Auth.password')}
          type="password"
          autoComplete="current-password"
          error={authFieldErrorText(t, errors.password, 'text')}
          {...register('password')}
        />
        {error && <ErrorBox message={error.message} />}
        {error?.code === 'email_not_verified' && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="font-semibold text-brand"
              onClick={async () => {
                await authApi.resendVerification(getValues('email')).catch(() => undefined);
                setResent(true);
              }}
            >
              {t('Auth.resend')}
            </button>
            <Link
              href={{ pathname: '/dev-inbox', query: { email: getValues('email') } }}
              className="text-muted underline"
            >
              {t('Auth.devInbox.open')}
            </Link>
            {resent && <span role="status">{t('Auth.resent')}</span>}
          </div>
        )}
        <SubmitButton busy={isSubmitting}>{t('Auth.login.submit')}</SubmitButton>
        <Link href="/forgot-password" className="text-center font-medium text-brand">
          {t('Auth.login.forgot')}
        </Link>
      </form>
    </AuthCard>
  );
}
