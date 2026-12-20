'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from '../../i18n/navigation';
import { useAuth } from '../../lib/auth';
import Icon from './Icon';

/** A sign-out button that is always on screen, so nobody has to open the account menu to leave. */
export default function SignOutButton({ collapsed = false, compact = false }: { collapsed?: boolean; compact?: boolean }) {
  const t = useTranslations('Shell');
  const router = useRouter();
  const { signOut } = useAuth();

  return (
    <button
      type="button"
      title={collapsed ? t('logout') : undefined}
      onClick={async () => {
        await signOut();
        router.replace('/');
      }}
      className={
        compact
          ? 'inline-flex shrink-0 items-center gap-1.5 rounded-md border border-danger/40 bg-surface px-2.5 py-1 text-sm font-semibold text-danger hover:bg-danger-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger'
          : `flex w-full items-center gap-2.5 rounded-lg px-3 py-2 font-semibold text-danger hover:bg-danger-soft focus-visible:outline-2 focus-visible:outline-danger ${collapsed ? 'lg:justify-center lg:px-0' : ''}`
      }
    >
      <Icon name="logout" size={compact ? 16 : 18} />
      <span className={collapsed ? 'lg:sr-only' : ''}>{t('logout')}</span>
    </button>
  );
}
