'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { AuthLink } from '../auth/AuthModalContext';
import { useAuth } from '../../lib/auth';
import Logo from '../brand/Logo';
import { NAV_SECTIONS, SECTION_IDS } from '../landing/content';
import LanguageSwitcher from '../LanguageSwitcher';
import Icon from '../shell/Icon';
import ThemeToggle from '../ThemeToggle';

const registerClass = 'rounded-lg bg-brand px-4 py-1.5 font-semibold text-white hover:bg-brand-dark';

function useActiveSection(enabled: boolean): string | null {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const targets = NAV_SECTIONS.map((k) => document.getElementById(SECTION_IDS[k])).filter(
      (el): el is HTMLElement => el !== null,
    );
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-80px 0px -55% 0px', threshold: [0, 0.25, 0.5] },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [enabled]);
  return active;
}

export default function PublicHeader({ sections = false }: { sections?: boolean }) {
  const t = useTranslations('Landing.nav');
  const { state } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const active = useActiveSection(sections);
  const signedIn = state.status === 'signedIn';

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const account = signedIn ? (
    <Link href="/dashboard" className={registerClass}>
      {t('dashboard')}
    </Link>
  ) : (
    <AuthLink mode="register" className={registerClass}>
      {t('register')}
    </AuthLink>
  );

  if (!sections) {
    return (
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3">
        <Link href="/">
          <Logo markClassName="h-9 w-auto" textClassName="text-xl" />
        </Link>
        <nav aria-label={t('label')} className="flex flex-wrap items-center gap-3">
          <Link href="/pricing" className="font-medium text-ink-soft hover:text-brand">
            {t('pricing')}
          </Link>
          {!signedIn && (
            <AuthLink mode="login" className="font-medium text-ink-soft hover:text-brand">
              {t('login')}
            </AuthLink>
          )}
          {account}
          <LanguageSwitcher />
          <ThemeToggle />
        </nav>
      </header>
    );
  }

  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" aria-label="Where2Open">
          <Logo markClassName="h-9 w-auto" textClassName="text-xl" />
        </Link>
        <nav aria-label={t('sectionsLabel')} className="hidden items-center gap-1 lg:flex">
          {NAV_SECTIONS.map((k) => {
            const isActive = active === SECTION_IDS[k];
            return (
              <a
                key={k}
                href={`#${SECTION_IDS[k]}`}
                aria-current={isActive ? 'location' : undefined}
                className={`rounded-md px-3 py-2 font-medium hover:bg-brand-soft hover:text-brand ${isActive ? 'bg-brand-soft text-brand-dark dark:text-brand' : 'text-ink-soft'}`}
              >
                {t(`sections.${k}`)}
              </a>
            );
          })}
        </nav>
        <nav aria-label={t('label')} className="flex items-center gap-3">
          <Link href="/pricing" className="hidden font-medium text-ink-soft hover:text-brand md:inline">
            {t('pricing')}
          </Link>
          {!signedIn && (
            <AuthLink mode="login" className="hidden font-medium text-ink-soft hover:text-brand md:inline">
              {t('login')}
            </AuthLink>
          )}
          {account}
          <span className="hidden md:inline">
            <LanguageSwitcher />
          </span>
          <ThemeToggle />
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="landing-mobile-menu"
            aria-label={menuOpen ? t('closeMenu') : t('openMenu')}
            onClick={() => setMenuOpen((o) => !o)}
            className="grid h-11 w-11 place-items-center rounded-lg border border-line text-ink-soft hover:bg-brand-soft lg:hidden"
          >
            <Icon name={menuOpen ? 'close' : 'menu'} size={20} />
          </button>
        </nav>
      </div>
      {menuOpen && (
        <div id="landing-mobile-menu" className="border-t border-line bg-surface px-4 pb-4 pt-2 lg:hidden">
          <ul className="grid">
            {NAV_SECTIONS.map((k) => (
              <li key={k}>
                <a
                  href={`#${SECTION_IDS[k]}`}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-11 items-center font-medium text-ink-soft hover:text-brand"
                >
                  {t(`sections.${k}`)}
                </a>
              </li>
            ))}
            <li className="md:hidden">
              <Link href="/pricing" className="flex min-h-11 items-center font-medium text-ink-soft hover:text-brand">
                {t('pricing')}
              </Link>
            </li>
            {!signedIn && (
              <li className="md:hidden">
                <AuthLink mode="login" onClick={() => setMenuOpen(false)} className="flex min-h-11 items-center font-medium text-ink-soft hover:text-brand">
                  {t('login')}
                </AuthLink>
              </li>
            )}
          </ul>
          <div className="mt-2 md:hidden">
            <LanguageSwitcher withIcon />
          </div>
        </div>
      )}
    </header>
  );
}
