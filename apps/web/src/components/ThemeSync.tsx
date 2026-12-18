'use client';

import { useEffect } from 'react';
import { useAuth } from '../lib/auth';
import { applyTheme } from '../lib/theme';

/**
 * Applies the signed-in person's saved theme, and follows the operating system while it is set to System.
 * A shared demo account has no lasting settings, so the choice made on this browser before signing in is kept.
 */
export default function ThemeSync() {
  const { state } = useAuth();
  const theme = state.status === 'signedIn' && !state.user.isDemo ? state.user.theme : null;

  useEffect(() => {
    if (!theme) return;
    applyTheme(theme);
    if (theme !== 'system') return;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [theme]);

  return null;
}
