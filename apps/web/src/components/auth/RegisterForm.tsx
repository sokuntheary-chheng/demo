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
import AuthCard from './AuthCard';
import EmailDisabledNotice from './EmailDisabledNotice';
import Field, { SubmitButton } from './Field';
import { useRedirectIfSignedIn } from './useRedirectIfSignedIn';

export default function RegisterForm() {
  const t = useTranslations() as Translate;
  useRedirectIfSignedIn();
  const emailDisabled = useEmailDisabled();
  const [closed, setClosed] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterRequest>({ resolver: zodResolver(registerSchema) });

  const onSubmit = handleSubmit(async (values) => {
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
      <AuthCard title={t('Auth.register.checkTitle')} subtitle={t('Auth.register.checkBody', { email: sentTo })}>
        <Link href={{ pathname: '/dev-inbox', query: { email: sentTo } }} className="font-semibold text-brand">
          {t('Auth.devInbox.open')}
        </Link>
        <p className="text-xs text-muted">{t('Auth.devInbox.note')}</p>
        <Link href="/login" className="text-muted underline">
          {t('Auth.register.toLogin')}
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={t('Auth.register.title')}
      subtitle={t('Auth.register.subtitle')}
      footer={
        <>
          {t('Auth.register.haveAccount')}{' '}
          <Link href="/login" className="font-semibold text-brand">
            {t('Auth.login.submit')}
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-3">
        <Field
          label={t('Auth.fullName')}
          autoComplete="name"
          error={authFieldErrorText(t, errors.fullName, 'text')}
          {...register('fullName')}
        />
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
          autoComplete="new-password"
          hint={t('Auth.register.passwordHint', { min: 10 })}
          error={authFieldErrorText(t, errors.password, 'password')}
          {...register('password')}
        />
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-1" {...register('acceptTerms')} />
          <span>{t('Auth.register.terms')}</span>
        </label>
        {errors.acceptTerms && (
          <p role="alert" className="text-xs text-danger">
            {t('Auth.errors.terms')}
          </p>
        )}
        {error && <ErrorBox message={error} />}
        <SubmitButton busy={isSubmitting}>{t('Auth.register.submit')}</SubmitButton>
      </form>
    </AuthCard>
  );
}
