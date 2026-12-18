'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema, type RegisterRequest } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from '../../i18n/navigation';
import { ApiRequestError, authApi } from '../../lib/api';
import { authFieldErrorText } from '../../lib/form-errors';
import type { Translate } from '../../lib/format';
import { useEmailDisabled } from '../../lib/queries';
import { ErrorBox } from '../ui';
import AuthFrame from './AuthFrame';
import { AuthLink } from './AuthModalContext';
import EmailDisabledNotice from './EmailDisabledNotice';
import Field, { SubmitButton } from './Field';
import { useRedirectIfSignedIn } from './useRedirectIfSignedIn';

export default function RegisterForm() {
  const t = useTranslations() as Translate;
  const tr = useTranslations('Auth.register');
  useRedirectIfSignedIn();
  const emailDisabled = useEmailDisabled();
  const [closed, setClosed] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [confirmTouched, setConfirmTouched] = useState(false);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterRequest>({ resolver: zodResolver(registerSchema) });
  const password = watch('password') ?? '';
  const mismatch = confirmTouched && confirm !== password;

  const onSubmit = handleSubmit(async (values) => {
    if (confirm !== values.password) return;
    setError(null);
    try {
      await authApi.register(values);
      setSentTo(values.email);
    } catch (e) {
      if (e instanceof ApiRequestError && e.code === 'email_disabled') {
        setClosed(true);
        return;
      }
      setError(
        e instanceof ApiRequestError && e.code === 'rate_limited'
          ? t('Auth.errors.rateLimited')
          : t('Auth.errors.generic'),
      );
    }
  });

  if (emailDisabled || closed) return <EmailDisabledNotice />;

  if (sentTo) {
    return (
      <AuthFrame title={t('Auth.register.checkTitle')} subtitle={t('Auth.register.checkBody', { email: sentTo })}>
        <Link href={{ pathname: '/dev-inbox', query: { email: sentTo } }} className="font-semibold text-brand">
          {t('Auth.devInbox.open')}
        </Link>
        <p className="text-xs text-muted">{t('Auth.devInbox.note')}</p>
        <AuthLink mode="login" className="text-muted underline">
          {t('Auth.register.toLogin')}
        </AuthLink>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      title={t('Auth.register.title')}
      subtitle={t('Auth.register.subtitle')}
      footer={
        <>
          {t('Auth.register.haveAccount')}{' '}
          <AuthLink mode="login" className="font-semibold text-brand">
            {t('Auth.login.submit')}
          </AuthLink>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          setConfirmTouched(true);
          return onSubmit(e);
        }}
        noValidate
        className="grid gap-3"
      >
        <Field
          label={t('Auth.fullName')}
          autoComplete="name"
          startIcon={<svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" /></svg>}
          error={authFieldErrorText(t, errors.fullName, 'text')}
          {...register('fullName')}
        />
        <Field
          label={t('Auth.login.emailLabel')}
          type="email"
          autoComplete="email"
          placeholder={t('Auth.login.emailPlaceholder')}
          startIcon={<svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 7 8.5 6 8.5-6" /></svg>}
          error={authFieldErrorText(t, errors.email, 'email')}
          {...register('email')}
        />
        <Field
          label={t('Auth.password')}
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          startIcon={<svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>}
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
          hint={t('Auth.register.passwordHint', { min: 10 })}
          error={authFieldErrorText(t, errors.password, 'password')}
          {...register('password')}
        />
        <Field
          label={tr('confirmLabel')}
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          onBlur={() => confirm.length > 0 && setConfirmTouched(true)}
          startIcon={<svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>}
          error={mismatch ? t('Auth.errors.passwordMismatch') : null}
        />
        <label className="flex cursor-pointer items-start gap-2 text-sm text-ink-soft">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand" {...register('acceptTerms')} />
          <span>
            {tr.rich('terms', {
              terms: (chunks) => (
                <Link href="/terms" target="_blank" rel="noopener" className="font-medium text-brand underline">
                  {chunks}
                </Link>
              ),
              privacy: (chunks) => (
                <Link href="/privacy" target="_blank" rel="noopener" className="font-medium text-brand underline">
                  {chunks}
                </Link>
              ),
            })}
          </span>
        </label>
        {errors.acceptTerms && (
          <p role="alert" className="text-xs text-danger">
            {t('Auth.errors.terms')}
          </p>
        )}
        {error && <ErrorBox message={error} />}
        <SubmitButton busy={isSubmitting}>{t('Auth.register.submit')}</SubmitButton>
      </form>
    </AuthFrame>
  );
}
