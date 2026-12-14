'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, usePathname, useRouter } from '../../i18n/navigation';
import { useAuth } from '../../lib/auth';
import { useSubscription, useUnreadCount } from '../../lib/queries';
import Logo, { LogoMark, LogoWordmark } from '../brand/Logo';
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
  const tp = useTranslations('Subscription');
  const subscription = useSubscription();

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
        <header className="flex items-center justify-between border-b border-line bg-surface px-3 py-2 lg:hidden">
          <Link href="/dashboard">
            <Logo markClassName="h-8 w-auto" textClassName="text-lg" />
          </Link>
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
          className={`${open ? 'flex' : 'hidden'} min-h-0 w-full shrink-0 flex-col gap-3 overflow-y-auto overflow-x-hidden border-r border-line bg-surface p-3 lg:flex lg:w-60`}
        >
          <Link href="/dashboard" className="hidden items-center gap-2.5 px-2 py-2 lg:flex">
            <LogoMark className="h-9 w-auto shrink-0" />
            <span className="grid leading-tight">
              <LogoWordmark className="text-lg" />
              <span className="text-xs font-medium text-muted">{t('city')}</span>
            </span>
          </Link>
          <nav aria-label={t('navLabel')} className="grid gap-4">
            {(['main', 'account'] as const).map((group) => (
              <div key={group} className="grid gap-1">
                {group === 'account' && (
                  <p className="mt-2 flex items-center gap-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {t('accountTools')}
                    <span aria-hidden className="h-px flex-1 bg-line" />
                  </p>
                )}
                {items
                  .filter((item) => item.group === group)
                  .map((item) => {
                    const active = isActive(pathname, item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2 font-medium ${active ? 'bg-brand-soft text-brand-dark' : 'text-ink-soft hover:bg-canvas'}`}
                      >
                        <Icon name={item.icon} />
                        {t(`nav.${item.key}`)}
                        {item.key === 'notifications' && unread > 0 && (
                          <span
                            className="ml-auto rounded-full bg-canvas px-2 py-0.5 text-xs font-semibold text-ink-soft"
                            aria-label={t('unread', { count: unread })}
                          >
                            {unread}
                          </span>
                        )}
                        {item.isNew && (
                          <span className="ml-auto rounded-full bg-canvas px-2 py-0.5 text-xs font-medium text-ink-soft">
                            {t('newBadge')}
                          </span>
                        )}
                      </Link>
                    );
                  })}
              </div>
            ))}
          </nav>
          <div className="mt-auto grid gap-2 border-t border-line pt-3">
            <AccountMenu />
            <div className="flex items-center justify-between px-1">
              {subscription.data && (
                <span className="rounded-full border border-line bg-canvas px-2 py-0.5 text-xs font-medium text-ink-soft">
                  {tp('planChip', { plan: tp(`planNames.${subscription.data.plan.code}`) })}
                </span>
              )}
              <span className="ml-auto">
                <LanguageSwitcher compact />
              </span>
            </div>
          </div>
        </aside>

        <main className="relative min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</main>
        <CompareTray />
      </div>
    </CompareProvider>
  );
}
