'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { authApi } from '../../lib/api';
import AuthCard from './AuthCard';

export default function VerifyEmail({ token }: { token?: string }) {
  const t = useTranslations('Auth.verify');
  const [state, setState] = useState<'working' | 'done' | 'failed'>(token ? 'working' : 'failed');

  useEffect(() => {
    if (!token) return;
    let live = true;
    authApi
      .verifyEmail(token)
      .then(() => live && setState('done'))
      .catch(() => live && setState('failed'));
    return () => {
      live = false;
    };
  }, [token]);

  return (
    <AuthCard title={t(state)}>
      {state === 'working' && <p role="status">{t('workingBody')}</p>}
      {state === 'done' && (
        <Link href="/login" className="font-semibold text-brand">
          {t('goLogin')}
        </Link>
      )}
      {state === 'failed' && <p role="alert">{t('failedBody')}</p>}
    </AuthCard>
  );
}
