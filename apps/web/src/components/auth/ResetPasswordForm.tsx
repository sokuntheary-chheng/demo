'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { passwordSchema } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Link } from '../../i18n/navigation';
import { authApi } from '../../lib/api';
import { authFieldErrorText } from '../../lib/form-errors';
import type { Translate } from '../../lib/format';
import { ErrorBox } from '../ui';
import AuthCard from './AuthCard';
import Field, { SubmitButton } from './Field';

const schema = z.object({ password: passwordSchema });

export default function ResetPasswordForm({ token }: { token?: string }) {
  const t = useTranslations() as Translate;
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ password: string }>({ resolver: zodResolver(schema) });

  if (!token) {
    return (
      <AuthCard title={t('Auth.reset.title')}>
        <p role="alert">{t('Auth.verify.failedBody')}</p>
        <Link href="/forgot-password" className="font-semibold text-brand">
          {t('Auth.reset.askAgain')}
        </Link>
      </AuthCard>
    );
  }

  if (done) {
    return (
      <AuthCard title={t('Auth.reset.done')}>
        <Link href="/login" className="font-semibold text-brand">
          {t('Auth.verify.goLogin')}
        </Link>
      </AuthCard>
    );
  }

  const onSubmit = handleSubmit(async ({ password }) => {
    setError(false);
    try {
      await authApi.resetPassword(token, password);
      setDone(true);
    } catch {
      setError(true);
    }
  });

  return (
    <AuthCard title={t('Auth.reset.title')}>
      <form onSubmit={onSubmit} noValidate className="grid gap-3">
        <Field
          label={t('Auth.reset.newPassword')}
          type="password"
          autoComplete="new-password"
          hint={t('Auth.register.passwordHint', { min: 10 })}
          error={authFieldErrorText(t, errors.password, 'password')}
          {...register('password')}
        />
        {error && <ErrorBox message={t('Auth.verify.failedBody')} />}
        <SubmitButton busy={isSubmitting}>{t('Auth.reset.submit')}</SubmitButton>
      </form>
    </AuthCard>
  );
}
