'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ApiRequestError, authApi } from '../../lib/api';
import { authFieldErrorText } from '../../lib/form-errors';
import type { Translate } from '../../lib/format';
import { PASSWORD_MIN, passwordChecks, passwordFormSchema, type PasswordFormValues } from '../../lib/settings';
import Field from '../auth/Field';
import { ErrorBox } from '../ui';
import { SettingsSection, SubmitDisabled, SuccessNote } from './parts';

export default function PasswordSection() {
  const t = useTranslations() as Translate;
  const [show, setShow] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const values = watch();
  const checks = passwordChecks(values.currentPassword ?? '', values.newPassword ?? '', values.confirmPassword ?? '');
  const type = show ? 'text' : 'password';

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setDone(false);
    setError(null);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      reset();
      setDone(true);
    } catch (e) {
      setError(
        e instanceof ApiRequestError && e.code === 'wrong_password'
          ? t('Settings.password.wrong')
          : e instanceof ApiRequestError && e.code === 'password_reused'
            ? t('Settings.password.reused')
            : e instanceof ApiRequestError && e.status === 429
              ? t('Settings.rateLimited')
              : t('Auth.errors.generic'),
      );
    }
  });

  const requirements: [boolean, string][] = [
    [checks.length, t('Settings.password.reqLength', { min: PASSWORD_MIN })],
    [checks.different, t('Settings.password.reqDifferent')],
    [checks.matches, t('Settings.password.reqMatch')],
  ];

  return (
    <SettingsSection id="password" title={t('Settings.password.title')} description={t('Settings.password.intro')}>
      <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-3">
        <Field
          label={t('Settings.password.current')}
          type={type}
          autoComplete="current-password"
          error={authFieldErrorText(t, errors.currentPassword, 'text')}
          {...register('currentPassword')}
        />
        <Field
          label={t('Settings.password.new')}
          type={type}
          autoComplete="new-password"
          error={authFieldErrorText(t, errors.newPassword, 'password')}
          {...register('newPassword')}
        />
        <Field
          label={t('Settings.password.confirm')}
          type={type}
          autoComplete="new-password"
          error={errors.confirmPassword ? t('Settings.password.mismatch') : null}
          {...register('confirmPassword')}
        />
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
          {t('Settings.password.show')}
        </label>
        <ul className="grid gap-0.5 text-xs text-muted" aria-label={t('Settings.password.requirements')}>
          {requirements.map(([met, label]) => (
            <li key={label}>
              <span aria-hidden="true">{met ? '✓' : '○'} </span>
              {label}
              <span className="sr-only"> — {met ? t('Settings.password.met') : t('Settings.password.notMet')}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">{t('Settings.password.signOutNote')}</p>
        {error && <ErrorBox message={error} />}
        {done && <SuccessNote>{t('Settings.password.done')}</SuccessNote>}
        <div>
          <SubmitDisabled busy={isSubmitting}>{t('Settings.password.submit')}</SubmitDisabled>
        </div>
      </form>
    </SettingsSection>
  );
}
