'use client';

import { useTranslations } from 'next-intl';
import { accountApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { SettingsSection } from './parts';

const COLLECTED = ['account', 'work', 'sessions', 'support'] as const;
const EXPORT_INCLUDES = ['profile', 'work', 'billing', 'messages'] as const;

export default function PrivacySection() {
  const t = useTranslations() as Translate;
  return (
    <SettingsSection id="privacy" title={t('Settings.privacy.title')} description={t('Settings.privacy.intro')}>
      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <h3 className="font-semibold">{t('Settings.privacy.exportTitle')}</h3>
          <p className="text-muted">{t('Settings.privacy.exportIntro')}</p>
          <ul className="mt-2 list-disc pl-5 text-muted">
            {EXPORT_INCLUDES.map((key) => (
              <li key={key}>{t(`Settings.privacy.exportIncludes.${key}`)}</li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">{t('Settings.privacy.exportExcludes')}</p>
          <a
            href={accountApi.exportUrl()}
            download
            className="mt-3 inline-block rounded-lg border border-line px-4 py-2 font-semibold hover:bg-brand-soft"
          >
            {t('Settings.privacy.download')}
          </a>
        </div>
        <div>
          <h3 className="font-semibold">{t('Settings.privacy.collectTitle')}</h3>
          <ul className="mt-1 list-disc pl-5 text-muted">
            {COLLECTED.map((key) => (
              <li key={key}>{t(`Settings.privacy.collect.${key}`)}</li>
            ))}
          </ul>
          <h3 className="mt-4 font-semibold">{t('Settings.privacy.useTitle')}</h3>
          <p className="text-muted">{t('Settings.privacy.use')}</p>
          <h3 className="mt-4 font-semibold">{t('Settings.privacy.retentionTitle')}</h3>
          <p className="text-muted">{t('Settings.privacy.retention')}</p>
          <p className="mt-3 text-xs text-muted">{t('Settings.privacy.noTracking')}</p>
        </div>
      </div>
    </SettingsSection>
  );
}
