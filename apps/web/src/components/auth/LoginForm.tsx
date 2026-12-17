'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { loginSchema, type LoginRequest } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useRouter } from '../../i18n/navigation';
import { ApiRequestError, authApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { authFieldErrorText } from '../../lib/form-errors';
import type { Translate } from '../../lib/format';
import { useDemoEnabled } from '../../lib/queries';
import { ErrorBox } from '../ui';
import AuthFrame from './AuthFrame';
import { AuthLink } from './AuthModalContext';
import DemoAccountDialog from './DemoAccountDialog';
import Field, { SubmitButton } from './Field';
import { useRedirectIfSignedIn } from './useRedirectIfSignedIn';

export function safeNext(next: string | undefined): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
}

export default function LoginForm({ next }: { next?: string }) {
  const t = useTranslations() as Translate;
  const router = useRouter();
  const { signIn, signInDemo } = useAuth();
  const demoEnabled = useDemoEnabled();
  const queryClient = useQueryClient();
  const [demoOpen, setDemoOpen] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);
  const target = safeNext(next);
  useRedirectIfSignedIn(target);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [resent, setResent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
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
      demo_busy: t('Auth.errors.demoBusy'),
      demo_taken: t('Auth.errors.demoTaken'),
    })[code] ?? t('Auth.errors.generic');

  const openDemo = () => {
    setDemoError(null);
    setDemoOpen(true);
  };

  const onPickDemo = async (account: string) => {
    setDemoError(null);
    setPicking(account);
    try {
      const user = await signInDemo(account);
      setDemoOpen(false);
      router.replace(user.onboarded ? target : '/onboarding');
    } catch (e) {
      const code = e instanceof ApiRequestError ? e.code : 'generic';
      setDemoError(messageFor(code));
      setPicking(null);
      if (code === 'demo_taken' || code === 'demo_busy') void queryClient.invalidateQueries({ queryKey: ['demo-accounts'] });
    }
  };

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
    <AuthFrame
      title={t('Auth.login.title')}
      subtitle={t('Auth.login.subtitle')}
      footer={
        <>
          {t('Auth.login.noAccount')}{' '}
          <AuthLink mode="register" className="font-semibold text-brand">
            {t('Auth.login.register')}
          </AuthLink>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-3">
        <Field
          label={t('Auth.login.emailLabel')}
          type="email"
          autoComplete="email"
          placeholder={t('Auth.login.emailPlaceholder')}
          startIcon={
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m3.5 7 8.5 6 8.5-6" />
            </svg>
          }
          error={authFieldErrorText(t, errors.email, 'email')}
          {...register('email')}
        />
        <Field
          label={t('Auth.password')}
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          error={authFieldErrorText(t, errors.password, 'text')}
          labelAction={
            <Link href="/forgot-password" className="text-sm font-medium text-brand hover:underline">
              {t('Auth.login.forgot')}
            </Link>
          }
          endAdornment={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-pressed={showPassword}
              aria-label={showPassword ? t('Auth.login.hide') : t('Auth.login.show')}
              className="grid h-9 w-9 place-items-center rounded-md text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
            >
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
                <circle cx="12" cy="12" r="3" />
                {showPassword && <path d="M4 4l16 16" />}
              </svg>
            </button>
          }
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
      </form>
      {demoEnabled && (
        <div className="mt-4 grid gap-2 border-t border-line pt-4 text-center">
          <p className="text-sm text-muted">{t('Auth.login.demoOr')}</p>
          <button
            type="button"
            onClick={openDemo}
            aria-haspopup="dialog"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-brand px-4 py-2 font-semibold text-brand transition-colors hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {t('Auth.login.demoButton')}
          </button>
          <p className="text-xs text-muted">{t('Auth.login.demoNote')}</p>
          <DemoAccountDialog open={demoOpen} onOpenChange={setDemoOpen} onPick={onPickDemo} picking={picking} error={demoError} />
        </div>
      )}
    </AuthFrame>
  );
}
