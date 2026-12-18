'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { authApi } from '../lib/api';
import { useAuth } from '../lib/auth';
import { applyTheme } from '../lib/theme';

const isDark = () => document.documentElement.dataset.theme === 'dark';

/** One click between light and dark. Signed in, the choice is saved to the account; signed out, or on a shared demo account, it stays on this browser. */
export default function ThemeToggle({ className = '' }: { className?: string }) {
  const t = useTranslations('Theme');
  const { state, setUser } = useAuth();
  const [dark, setDark] = useState(false);
  const savedTheme = state.status === 'signedIn' ? state.user.theme : null;

  useEffect(() => {
    setDark(isDark());
    const observer = new MutationObserver(() => setDark(isDark()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  async function toggle() {
    const next = dark ? 'light' : 'dark';
    applyTheme(next);
    if (state.status !== 'signedIn' || state.user.isDemo) return;
    try {
      setUser(await authApi.updatePreferences({ theme: next }));
    } catch {
      applyTheme(savedTheme ?? 'system');
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? t('toLight') : t('toDark')}
      title={dark ? t('toLight') : t('toDark')}
      className={`grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-ink-soft hover:bg-brand-soft ${className}`}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : (
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        )}
      </svg>
    </button>
  );
}
