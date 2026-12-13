'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, usePathname, useRouter } from '../../i18n/navigation';
import { useAuth } from '../../lib/auth';
import { useUnreadCount } from '../../lib/queries';
import LanguageSwitcher from '../LanguageSwitcher';
import { Spinner } from '../ui';
import AccountMenu from './AccountMenu';
import CompareTray, { CompareProvider } from './CompareTray';
import Icon from './Icon';
import { NAV_ITEMS } from './nav';

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations('Shell');
  const { state } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const unread = useUnreadCount().data ?? 0;

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (state.status === 'anonymous')
      router.replace(state.loggedOut ? '/login' : { pathname: '/login', query: { next: pathname } });
    else if (state.status === 'signedIn' && !state.user.onboarded && pathname !== '/onboarding')
      router.replace('/onboarding');
  }, [state, pathname, router]);

  if (state.status !== 'signedIn') {
    return (
      <div className="grid h-screen place-items-center">
        <Spinner label={t('checkingSession')} />
      </div>
    );
  }

  const { user } = state;
  const items = NAV_ITEMS.filter((i) => !i.admin || user.role !== 'user');

  return (
    <CompareProvider>
      <div className="flex h-screen flex-col lg:flex-row">
        <header className="flex items-center justify-between border-b border-line bg-white px-3 py-2 lg:hidden">
          <span className="text-lg font-extrabold">Where2Open</span>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="app-sidebar"
            onClick={() => setOpen((v) => !v)}
            className="rounded-lg border border-line px-3 py-1.5 font-semibold"
          >
            {t('menu')}
          </button>
        </header>

        <aside
          id="app-sidebar"
          className={`${open ? 'flex' : 'hidden'} min-h-0 w-full shrink-0 flex-col gap-3 overflow-y-auto border-r border-line bg-white p-3 lg:flex lg:w-60`}
        >
          <Link href="/dashboard" className="hidden px-2 py-1 text-xl font-extrabold tracking-tight lg:block">
            Where2Open
          </Link>
          <nav aria-label={t('navLabel')} className="grid gap-1">
            {items.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 font-medium ${active ? 'bg-brand text-white' : 'text-ink-soft hover:bg-brand-soft'}`}
                >
                  <Icon name={item.icon} />
                  {t(`nav.${item.key}`)}
                  {item.key === 'notifications' && unread > 0 && (
                    <span
                      className="ml-auto rounded-full bg-danger px-2 py-0.5 text-xs font-bold text-white"
                      aria-label={t('unread', { count: unread })}
                    >
                      {unread}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
          <div className="mt-auto grid gap-2">
            <LanguageSwitcher />
            <AccountMenu />
          </div>
        </aside>

        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</main>
        <CompareTray />
      </div>
    </CompareProvider>
  );
}
