'use client';

import { DATE_FORMATS, NUMBER_FORMATS, THEMES, type DateFormat, type NumberFormat, type Theme } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { ApiRequestError, authApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { DEFAULT_DISPLAY, formatDate, formatNumber } from '../../lib/display-format';
import type { Translate } from '../../lib/format';
import { ErrorBox } from '../ui';
import { SelectField, SettingsSection, SubmitDisabled, SuccessNote } from './parts';

const SAMPLE_DATE = new Date('2026-12-26T09:05:00Z');
const SAMPLE_NUMBER = 1234567.8;

export default function PreferencesSection() {
  const t = useTranslations() as Translate;
  const { state, setUser } = useAuth();
  const user = state.status === 'signedIn' ? state.user : null;
  const savedDate: DateFormat = user?.dateFormat ?? DEFAULT_DISPLAY.dateFormat;
  const savedNumber: NumberFormat = user?.numberFormat ?? DEFAULT_DISPLAY.numberFormat;
  const timezone = user?.timezone ?? DEFAULT_DISPLAY.timezone;
  const savedTheme: Theme = user?.theme ?? 'system';
  const [theme, setTheme] = useState<Theme>(savedTheme);
  const [dateFormat, setDateFormat] = useState<DateFormat>(savedDate);
  const [numberFormat, setNumberFormat] = useState<NumberFormat>(savedNumber);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = dateFormat !== savedDate || numberFormat !== savedNumber || theme !== savedTheme;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setDone(false);
    setError(null);
    try {
      setUser(await authApi.updatePreferences({ dateFormat, numberFormat, theme }));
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
          id="settings-theme"
          label={t('Settings.preferences.theme')}
          hint={t('Settings.preferences.themeNote')}
          value={theme}
          onChange={(e) => {
            setTheme(e.target.value as Theme);
            setDone(false);
          }}
        >
          {THEMES.map((value) => (
            <option key={value} value={value}>
              {t(`Settings.preferences.themes.${value}`)}
            </option>
          ))}
        </SelectField>
        <SelectField
          id="settings-date-format"
          label={t('Settings.preferences.dateFormat')}
          hint={t('Settings.preferences.preview', { sample: formatDate(SAMPLE_DATE, { timezone, dateFormat }) })}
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
        <SelectField
          id="settings-number-format"
          label={t('Settings.preferences.numberFormat')}
          hint={t('Settings.preferences.preview', { sample: formatNumber(SAMPLE_NUMBER, numberFormat) })}
          value={numberFormat}
          onChange={(e) => {
            setNumberFormat(e.target.value as NumberFormat);
            setDone(false);
          }}
        >
          {NUMBER_FORMATS.map((format) => (
            <option key={format} value={format}>
              {t(`Settings.preferences.numberFormats.${format}`)}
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
