'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from '../../i18n/navigation';
import { authApi } from '../../lib/api';
import { authFieldErrorText } from '../../lib/form-errors';
import type { Translate } from '../../lib/format';
import { useEmailDisabled } from '../../lib/queries';
import { ErrorBox } from '../ui';
import AuthCard from './AuthCard';
import EmailDisabledNotice from './EmailDisabledNotice';
import Field, { SubmitButton } from './Field';

export default function ForgotPasswordForm() {
  const t = useTranslations() as Translate;
  const emailDisabled = useEmailDisabled();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string }>({ resolver: zodResolver(forgotPasswordSchema) });

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(false);
    try {
      await authApi.forgotPassword(email);
      setSentTo(email);
    } catch {
      setError(true);
    }
  });

  if (emailDisabled) return <EmailDisabledNotice />;

  if (sentTo) {
    return (
      <AuthCard title={t('Auth.forgot.sentTitle')} subtitle={t('Auth.forgot.sentBody', { email: sentTo })}>
        <Link href={{ pathname: '/dev-inbox', query: { email: sentTo } }} className="font-semibold text-brand">
          {t('Auth.devInbox.open')}
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={t('Auth.forgot.title')}
      subtitle={t('Auth.forgot.intro')}
      footer={
        <Link href="/login" className="font-semibold text-brand">
          {t('Auth.register.toLogin')}
        </Link>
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
        {error && <ErrorBox message={t('Auth.errors.generic')} />}
        <SubmitButton busy={isSubmitting}>{t('Auth.forgot.submit')}</SubmitButton>
      </form>
    </AuthCard>
  );
}
