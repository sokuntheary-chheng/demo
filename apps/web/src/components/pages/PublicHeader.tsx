'use client';

import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { useAuth } from '../../lib/auth';
import Logo from '../brand/Logo';
import LanguageSwitcher from '../LanguageSwitcher';

export default function PublicHeader() {
  const t = useTranslations('Landing.nav');
  const { state } = useAuth();
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3">
      <Link href="/">
        <Logo markClassName="h-9 w-auto" textClassName="text-xl" />
      </Link>
      <nav className="flex flex-wrap items-center gap-3">
        <Link href="/pricing" className="font-medium text-ink-soft hover:text-brand">
          {t('pricing')}
        </Link>
        {state.status === 'signedIn' ? (
          <Link
            href="/dashboard"
            className="rounded-lg bg-brand px-4 py-1.5 font-semibold text-white hover:bg-brand-dark"
          >
            {t('dashboard')}
          </Link>
        ) : (
          <>
            <Link href="/login" className="font-medium text-ink-soft hover:text-brand">
              {t('login')}
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-brand px-4 py-1.5 font-semibold text-white hover:bg-brand-dark"
            >
              {t('register')}
            </Link>
          </>
        )}
        <LanguageSwitcher />
      </nav>
    </header>
  );
}
