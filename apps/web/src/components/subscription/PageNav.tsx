'use client';

import { useTranslations } from 'next-intl';
import type { Translate } from '../../lib/format';
import SectionNav from '../SectionNav';

export const NAV_SECTIONS = ['current', 'plans', 'compare', 'requests', 'faq'] as const;

export default function PageNav({ ready }: { ready: boolean }) {
  const t = useTranslations() as Translate;
  return (
    <SectionNav
      ids={NAV_SECTIONS}
      label={t('Subscription.sectionsLabel')}
      labelFor={(id) => t(`Subscription.sections.${id}`)}
      backToTopLabel={t('Subscription.backToTop')}
      ready={ready}
    />
  );
}
