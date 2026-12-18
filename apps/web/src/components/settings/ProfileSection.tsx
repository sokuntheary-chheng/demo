'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { updateProfileSchema } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { ApiRequestError, authApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { DEFAULT_DISPLAY, timezoneOffsetLabel, timezoneOptions } from '../../lib/display-format';
import { authFieldErrorText } from '../../lib/form-errors';
import type { Translate } from '../../lib/format';
import { profileChanged } from '../../lib/settings';
import Field from '../auth/Field';
import { ErrorBox } from '../ui';
import { SelectField, SettingsSection, SubmitDisabled, SuccessNote } from './parts';

type ProfileValues = z.infer<typeof updateProfileSchema>;

export default function ProfileSection() {
  const t = useTranslations() as Translate;
  const { state, setUser } = useAuth();
  const user = state.status === 'signedIn' ? state.user : null;
  const saved = {
    fullName: user?.fullName ?? '',
    language: user?.language ?? 'en',
    timezone: user?.timezone ?? DEFAULT_DISPLAY.timezone,
  };
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ProfileValues>({ resolver: zodResolver(updateProfileSchema), defaultValues: saved });

  const draft = watch();
  const dirty = profileChanged(saved, {
    fullName: draft.fullName ?? '',
    language: draft.language ?? saved.language,
    timezone: draft.timezone ?? saved.timezone,
  });

  const onSubmit = handleSubmit(async (values) => {
    setDone(false);
    setError(null);
    try {
      const next = await authApi.updateProfile(values);
      setUser(next);
      reset({ fullName: next.fullName, language: next.language, timezone: next.timezone });
      setDone(true);
    } catch (e) {
      setError(e instanceof ApiRequestError && e.status === 429 ? t('Settings.rateLimited') : t('Auth.errors.generic'));
    }
  });

  return (
    <SettingsSection id="profile" title={t('Settings.profile.title')} description={t('Settings.profile.intro')}>
      <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-3">
        <Field
          label={t('Auth.fullName')}
          autoComplete="name"
          maxLength={150}
          error={authFieldErrorText(t, errors.fullName, 'text')}
          {...register('fullName', { onChange: () => setDone(false) })}
        />
        <SelectField
          id="settings-language"
          label={t('Settings.profile.language')}
          hint={t('Settings.profile.khmerNote')}
          {...register('language', { onChange: () => setDone(false) })}
        >
          <option value="en">{t('Language.en')}</option>
          <option value="km">
            {t('Language.km')} ({t('Settings.profile.draft')})
          </option>
        </SelectField>
        <SelectField
          id="settings-timezone"
          label={t('Settings.profile.timezone')}
          hint={t('Settings.profile.timezoneNote')}
          {...register('timezone', { onChange: () => setDone(false) })}
        >
          {timezoneOptions(saved.timezone).map((zone) => (
            <option key={zone} value={zone}>
              {zone.replaceAll('_', ' ')} ({timezoneOffsetLabel(zone)})
            </option>
          ))}
        </SelectField>
        {error && <ErrorBox message={error} />}
        {done && !dirty && <SuccessNote>{t('Settings.profile.saved')}</SuccessNote>}
        <div>
          <SubmitDisabled busy={isSubmitting} disabled={!dirty}>
            {t('Settings.profile.save')}
          </SubmitDisabled>
        </div>
      </form>
    </SettingsSection>
  );
}
