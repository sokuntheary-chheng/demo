'use client';

import { useTranslations } from 'next-intl';
import type { Translate } from '../../lib/format';
import SectionNav from '../SectionNav';
import { SETTINGS_SECTIONS } from './parts';

export default function SettingsNav() {
  const t = useTranslations() as Translate;
  return (
    <SectionNav
      ids={SETTINGS_SECTIONS}
      label={t('Settings.nav.label')}
      labelFor={(id) => t(`Settings.nav.${id}`)}
      backToTopLabel={t('Settings.backToTop')}
      danger="delete"
    />
  );
}
