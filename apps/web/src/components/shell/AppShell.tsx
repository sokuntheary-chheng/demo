'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, usePathname, useRouter } from '../../i18n/navigation';
import { useAuth } from '../../lib/auth';
import { useSubscription, useUnreadCount } from '../../lib/queries';
import Logo, { LogoMark, LogoWordmark } from '../brand/Logo';
import LanguageSwitcher from '../LanguageSwitcher';
import ThemeToggle from '../ThemeToggle';
import { Spinner } from '../ui';
import AccountMenu from './AccountMenu';
import CompareTray, { CompareProvider } from './CompareTray';
import DemoPresence from './DemoPresence';
import Icon from './Icon';
import { NAV_ITEMS } from './nav';
import SignOutButton from './SignOutButton';

const SIDEBAR_KEY = 'w2o.sidebar.collapsed';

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

  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    setCollapsed(localStorage.getItem(SIDEBAR_KEY) === '1');
  }, []);

  function toggleCollapsed() {
    setCollapsed((v) => {
      localStorage.setItem(SIDEBAR_KEY, v ? '0' : '1');
      return !v;
    });
  }

  function onSidebarClick(e: MouseEvent<HTMLElement>) {
    const target = e.target as HTMLElement;
    if (!e.currentTarget.contains(target)) return;
    if (target.closest('a, button, input, select, textarea, [role="menuitem"], [role="dialog"]')) return;
    toggleCollapsed();
  }

  useEffect(() => {
    if (state.status === 'anonymous')
      router.replace(state.loggedOut ? '/' : { pathname: '/login', query: { next: pathname } });
    else if (state.status === 'signedIn' && !state.user.onboarded && pathname !== '/onboarding')
      router.replace('/onboarding');
  }, [state, pathname, router]);

  if (state.status !== 'signedIn') {
    return (
      <div className="w2o-fade-in grid h-screen place-items-center">
        <Spinner label={t('checkingSession')} />
      </div>
    );
  }

  const { user } = state;
  const items = NAV_ITEMS.filter((i) => !i.admin || user.role !== 'user');

  return (
    <CompareProvider>
      <DemoPresence />
      <div className="flex h-screen flex-col lg:flex-row">
        <header className="flex items-center justify-between border-b border-line bg-surface px-3 py-2 lg:hidden">
          <Link href="/dashboard">
            <Logo markClassName="h-8 w-auto" textClassName="text-lg" />
          </Link>
          <div className="flex items-center gap-2">
            {!user.isDemo && <SignOutButton compact />}
            <button
              type="button"
              aria-expanded={open}
              aria-controls="app-sidebar"
              onClick={() => setOpen((v) => !v)}
              className="rounded-lg border border-line px-3 py-1.5 font-semibold"
            >
              {t('menu')}
            </button>
          </div>
        </header>

        <aside
          id="app-sidebar"
          onClick={onSidebarClick}
          className={`${open ? 'flex' : 'hidden'} min-h-0 w-full shrink-0 flex-col gap-3 overflow-y-auto overflow-x-hidden border-r border-line bg-surface p-3 transition-[width] duration-200 lg:flex ${collapsed ? 'lg:w-16 lg:px-2 lg:cursor-e-resize' : 'lg:w-60 lg:cursor-w-resize'}`}
        >
          <div
            className={`group/logo relative hidden items-center gap-1 lg:flex ${collapsed ? 'justify-center border-b border-line pb-3' : 'justify-between'}`}
          >
            <Link
              href="/dashboard"
              className={`flex min-w-0 items-center gap-2.5 px-1 py-2 transition-opacity ${collapsed ? 'group-hover/logo:opacity-0' : ''}`}
            >
              <LogoMark className="h-9 w-auto shrink-0" />
              <span className={`grid leading-tight ${collapsed ? 'lg:sr-only' : ''}`}>
                <LogoWordmark className="text-lg" />
                <span className="text-xs font-medium text-muted">{t('city')}</span>
              </span>
            </Link>
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-expanded={!collapsed}
              aria-controls="app-sidebar"
              aria-label={collapsed ? t('expandSidebar') : t('collapseSidebar')}
              className={
                collapsed
                  ? 'absolute inset-x-0 top-0 bottom-3 grid place-items-center rounded-md text-ink-soft opacity-0 transition-opacity hover:bg-canvas group-hover/logo:opacity-100 focus-visible:opacity-100'
                  : 'grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted hover:bg-canvas'
              }
            >
              <Icon name="menu" size={18} />
            </button>
          </div>
          <nav aria-label={t('navLabel')} className="grid gap-4">
            {(['main', 'account'] as const).map((group) => (
              <div key={group} className="grid gap-1">
                {group === 'account' && (
                  <p
                    className={`mt-2 flex items-center gap-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted ${collapsed ? 'lg:hidden' : ''}`}
                  >
                    {t('accountTools')}
                    <span aria-hidden className="h-px flex-1 bg-line" />
                  </p>
                )}
                {group === 'account' && collapsed && <span aria-hidden className="mx-1 my-1 hidden h-px bg-line lg:block" />}
                {items
                  .filter((item) => item.group === group)
                  .map((item) => {
                    const active = isActive(pathname, item.href);
                    const label = t(`nav.${item.key}`);
                    const hasDot = (item.key === 'notifications' && unread > 0) || item.isNew;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={collapsed ? label : undefined}
                        aria-current={active ? 'page' : undefined}
                        className={`relative flex items-center gap-3 rounded-lg px-3 py-2 font-medium ${collapsed ? 'lg:justify-center lg:px-0 lg:py-3' : ''} ${active ? 'bg-brand-soft text-brand-dark' : 'text-ink-soft hover:bg-canvas'}`}
                      >
                        {active && collapsed && (
                          <span aria-hidden className="absolute -left-2 top-1/2 hidden h-8 w-1 -translate-y-1/2 rounded-r bg-brand lg:block" />
                        )}
                        <span className="relative">
                          <Icon name={item.icon} size={20} />
                          {collapsed && hasDot && (
                            <span aria-hidden className="absolute -right-1 -top-1 hidden h-2.5 w-2.5 rounded-full bg-brand ring-2 ring-surface lg:block" />
                          )}
                        </span>
                        <span className={collapsed ? 'lg:sr-only' : ''}>{label}</span>
                        {item.key === 'notifications' && unread > 0 && (
                          <span
                            className={`ml-auto rounded-full bg-canvas px-2 py-0.5 text-xs font-semibold text-ink-soft ${collapsed ? 'lg:hidden' : ''}`}
                            aria-label={t('unread', { count: unread })}
                          >
                            {unread}
                          </span>
                        )}
                        {item.isNew && (
                          <span
                            className={`ml-auto rounded-full bg-canvas px-2 py-0.5 text-xs font-medium text-ink-soft ${collapsed ? 'lg:hidden' : ''}`}
                          >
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
            <AccountMenu collapsed={collapsed} />
            <SignOutButton collapsed={collapsed} />
            <div className={`flex items-center justify-between px-1 ${collapsed ? 'lg:justify-center' : ''}`}>
              {subscription.data && (
                <span className="rounded-full border border-line bg-canvas px-2 py-0.5 text-xs font-medium text-ink-soft">
                  <span className={collapsed ? 'lg:hidden' : ''}>
                    {tp('planChip', { plan: tp(`planNames.${subscription.data.plan.code}`) })}
                  </span>
                  <span className={`hidden ${collapsed ? 'lg:inline' : ''}`}>
                    {tp(`planNames.${subscription.data.plan.code}`)}
                  </span>
                </span>
              )}
              <span className={`ml-auto flex items-center gap-2 ${collapsed ? 'lg:flex-col' : ''}`}>
                <ThemeToggle />
                <span className={collapsed ? 'lg:hidden' : ''}>
                  <LanguageSwitcher compact />
                </span>
              </span>
            </div>
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {user.isDemo && (
            <div role="status" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b border-line bg-brand/10 px-4 py-1.5 text-sm text-ink-soft">
              <p>{t('demoBanner')}</p>
              <SignOutButton compact />
            </div>
          )}
          <main className="relative min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</main>
        </div>
        <CompareTray />
      </div>
    </CompareProvider>
  );
}
