'use client';

import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import AuthCard from './AuthCard';

export default function EmailDisabledNotice() {
  const t = useTranslations('Auth.emailDisabled');
  return (
    <AuthCard title={t('title')} subtitle={t('body')}>
      <Link href="/login" className="font-semibold text-brand">
        {t('toLogin')}
      </Link>
    </AuthCard>
  );
}
