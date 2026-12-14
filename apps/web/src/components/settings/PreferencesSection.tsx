'use client';

import { DATE_FORMATS, type DateFormat } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { ApiRequestError, authApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { DEFAULT_DISPLAY, formatDate } from '../../lib/display-format';
import type { Translate } from '../../lib/format';
import { ErrorBox } from '../ui';
import { SelectField, SettingsSection, SubmitDisabled, SuccessNote } from './parts';

export default function PreferencesSection() {
  const t = useTranslations() as Translate;
  const { state, setUser } = useAuth();
  const user = state.status === 'signedIn' ? state.user : null;
  const savedFormat: DateFormat = user?.dateFormat ?? DEFAULT_DISPLAY.dateFormat;
  const timezone = user?.timezone ?? DEFAULT_DISPLAY.timezone;
  const [dateFormat, setDateFormat] = useState<DateFormat>(savedFormat);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sample = new Date('2026-12-26T09:05:00Z');
  const dirty = dateFormat !== savedFormat;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setDone(false);
    setError(null);
    try {
      setUser(await authApi.updatePreferences({ dateFormat }));
      setDone(true);
    } catch (e) {
      setError(e instanceof ApiRequestError && e.status === 429 ? t('Settings.rateLimited') : t('Auth.errors.generic'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsSection
      id="preferences"
      title={t('Settings.preferences.title')}
      description={t('Settings.preferences.intro')}
    >
      <form onSubmit={submit} className="grid max-w-md gap-3">
        <SelectField
          id="settings-date-format"
          label={t('Settings.preferences.dateFormat')}
          hint={t('Settings.preferences.preview', { sample: formatDate(sample, { timezone, dateFormat }) })}
          value={dateFormat}
          onChange={(e) => {
            setDateFormat(e.target.value as DateFormat);
            setDone(false);
          }}
        >
          {DATE_FORMATS.map((format) => (
            <option key={format} value={format}>
              {t(`Settings.preferences.dateFormats.${format}`)}
            </option>
          ))}
        </SelectField>
        <p className="text-xs text-muted">
          {t('Settings.preferences.timezoneLine', { timezone: timezone.replaceAll('_', ' ') })}{' '}
          <a href="#profile" className="font-semibold text-brand-dark hover:underline">
            {t('Settings.preferences.changeInProfile')}
          </a>
        </p>
        <p className="text-xs text-muted">{t('Settings.preferences.billingNote')}</p>
        <p className="text-xs text-muted">{t('Settings.preferences.unavailable')}</p>
        {error && <ErrorBox message={error} />}
        {done && !dirty && <SuccessNote>{t('Settings.preferences.saved')}</SuccessNote>}
        <div>
          <SubmitDisabled busy={busy} disabled={!dirty}>
            {t('Settings.preferences.save')}
          </SubmitDisabled>
        </div>
      </form>
    </SettingsSection>
  );
}
