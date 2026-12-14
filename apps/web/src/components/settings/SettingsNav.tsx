'use client';

import { useTranslations } from 'next-intl';
import type { Translate } from '../../lib/format';
import { SETTINGS_SECTIONS } from './parts';

/** Anchor links to the sections of the one page. A native link keeps keyboard and screen reader behaviour. */
export default function SettingsNav() {
  const t = useTranslations() as Translate;
  return (
    <nav aria-label={t('Settings.nav.label')} className="lg:sticky lg:top-4 lg:self-start">
      <ul className="flex gap-1 overflow-x-auto pb-1 lg:grid lg:overflow-visible lg:pb-0">
        {SETTINGS_SECTIONS.map((id) => (
          <li key={id} className="shrink-0">
            <a
              href={`#${id}`}
              className={`block rounded-lg px-3 py-1.5 font-medium hover:bg-brand-soft ${
                id === 'delete' ? 'text-danger' : 'text-ink-soft'
              }`}
            >
              {t(`Settings.nav.${id}`)}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
