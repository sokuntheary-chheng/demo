'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { accountApi, ApiRequestError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { Translate } from '../../lib/format';
import Field from '../auth/Field';
import ConfirmDialog from '../ConfirmDialog';
import { ErrorBox } from '../ui';
import { SettingsSection } from './parts';

const DELETED = ['profile', 'work', 'billing', 'sessions'] as const;
const RETAINED = ['data', 'audit', 'open'] as const;

export default function DeleteSection() {
  const t = useTranslations() as Translate;
  const { signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = password.length > 0 && typed === 'DELETE';

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await accountApi.deleteAccount(password);
      await signOut();
    } catch (e) {
      setBusy(false);
      setError(
        e instanceof ApiRequestError && e.code === 'wrong_password'
          ? t('Settings.delete.wrong')
          : e instanceof ApiRequestError && e.code === 'last_super_admin'
            ? t('Settings.delete.lastAdmin')
            : e instanceof ApiRequestError && e.status === 429
              ? t('Settings.rateLimited')
              : t('Settings.delete.failed'),
      );
    }
  }

  return (
    <SettingsSection id="delete" danger title={t('Settings.delete.title')} description={t('Settings.delete.intro')}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <h3 className="font-semibold">{t('Settings.delete.deletedTitle')}</h3>
          <ul className="mt-1 list-disc pl-5 text-muted">
            {DELETED.map((key) => (
              <li key={key}>{t(`Settings.delete.deleted.${key}`)}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="font-semibold">{t('Settings.delete.retainedTitle')}</h3>
          <ul className="mt-1 list-disc pl-5 text-muted">
            {RETAINED.map((key) => (
              <li key={key}>{t(`Settings.delete.retained.${key}`)}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="mt-3 font-medium text-danger">{t('Settings.delete.immediate')}</p>
      <p className="text-xs text-muted">
        {t('Settings.delete.exportFirst')}{' '}
        <a href="#privacy" className="font-semibold text-brand-dark hover:underline">
          {t('Settings.delete.exportLink')}
        </a>
      </p>
      <div className="mt-4 grid max-w-md gap-3">
        <Field
          label={t('Settings.delete.password')}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Field
          label={t('Settings.delete.typeDelete')}
          autoComplete="off"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
        {error && <ErrorBox message={error} />}
        <div>
          {ready ? (
            <ConfirmDialog
              trigger={t('Settings.delete.confirm')}
              title={t('Settings.delete.confirmTitle')}
              body={t('Settings.delete.confirmBody')}
              confirmLabel={t('Settings.delete.confirm')}
              cancelLabel={t('Settings.keep')}
              busy={busy}
              onConfirm={remove}
            />
          ) : (
            <button
              type="button"
              disabled
              className="rounded-lg border border-danger/40 px-4 py-2 font-semibold text-danger opacity-60"
            >
              {t('Settings.delete.confirm')}
            </button>
          )}
        </div>
      </div>
    </SettingsSection>
  );
}
