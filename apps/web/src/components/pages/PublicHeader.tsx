'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { AuthLink } from '../auth/AuthModalContext';
import { useAuth } from '../../lib/auth';
import { useSignUpOpen } from '../../lib/queries';
import Logo from '../brand/Logo';
import FeedbackDialog from '../feedback/FeedbackDialog';
import { WATCHED_SECTIONS } from '../landing/content';
import { DesktopNav, MobileNav } from '../landing/NavMenu';
import LanguageSwitcher from '../LanguageSwitcher';
import Icon from '../shell/Icon';
import ThemeToggle from '../ThemeToggle';

const registerClass = 'shrink-0 whitespace-nowrap rounded-lg bg-brand px-3 py-1.5 font-semibold text-white hover:bg-brand-dark';

function useActiveSection(enabled: boolean): string | null {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const targets = WATCHED_SECTIONS.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => el !== null);
    const onScroll = () => window.scrollY < 120 && setActive(null);
    window.addEventListener('scroll', onScroll, { passive: true });
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-80px 0px -55% 0px', threshold: [0, 0.25, 0.5] },
    );
    targets.forEach((el) => observer.observe(el));
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, [enabled]);
  return active;
}

/**
 * The public header. On the landing page (`sections`) it is fixed and its menu items scroll within the page;
 * on /pricing, /privacy and /terms it sticks to the top and the same items link back to "/#section".
 */
export default function PublicHeader({ sections = false }: { sections?: boolean }) {
  const t = useTranslations('Landing.nav');
  const { state } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const active = useActiveSection(sections);
  const signedIn = state.status === 'signedIn';
  const signUpOpen = useSignUpOpen();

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
  ) : signUpOpen ? (
    <AuthLink mode="register" className={registerClass}>
      {t('register')}
    </AuthLink>
  ) : (
    <AuthLink mode="login" className={registerClass}>
      {t('login')}
    </AuthLink>
  );

  const openFeedback = () => setFeedbackOpen(true);

  return (
    <header className={`${sections ? 'fixed inset-x-0' : 'sticky'} top-0 z-40 border-b border-line bg-surface/95 backdrop-blur`}>
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" aria-label="Where2Open">
          <Logo markClassName="h-9 w-auto" textClassName="text-xl" />
        </Link>
        <DesktopNav sections={sections} active={active} onFeedback={openFeedback} />
        <div className="flex items-center gap-3">
          {!signedIn && signUpOpen && (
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
        </div>
      </div>
      {menuOpen && (
        <div id="landing-mobile-menu" className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-line bg-surface px-4 pb-4 pt-2 lg:hidden">
          <MobileNav sections={sections} active={active} onFeedback={openFeedback} onNavigate={() => setMenuOpen(false)} />
          {!signedIn && signUpOpen && (
            <AuthLink mode="login" onClick={() => setMenuOpen(false)} className="flex min-h-11 items-center border-t border-line font-medium text-ink-soft hover:text-brand md:hidden">
              {t('login')}
            </AuthLink>
          )}
          <div className="mt-2 md:hidden">
            <LanguageSwitcher withIcon />
          </div>
        </div>
      )}
      <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />
    </header>
  );
}
