'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { accountApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import AuthCard from './AuthCard';

export default function ConfirmEmailChange({ token }: { token?: string }) {
  const t = useTranslations('Auth.changeEmail');
  const [state, setState] = useState<'working' | 'done' | 'failed'>(token ? 'working' : 'failed');
  const started = useRef(false);
  const { signOut } = useAuth();

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    accountApi
      .confirmEmailChange(token)
      .then(() => signOut().then(() => setState('done')))
      .catch(() => setState('failed'));
  }, [token, signOut]);

  return (
    <AuthCard title={t(state)}>
      {state === 'working' && <p role="status">{t('workingBody')}</p>}
      {state === 'done' && (
        <>
          <p role="status">{t('doneBody')}</p>
          <Link href="/login" className="mt-3 inline-block font-semibold text-brand">
            {t('goLogin')}
          </Link>
        </>
      )}
      {state === 'failed' && <p role="alert">{t('failedBody')}</p>}
    </AuthCard>
  );
}
