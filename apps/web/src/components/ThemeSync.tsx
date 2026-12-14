'use client';

import { useEffect } from 'react';
import { useAuth } from '../lib/auth';
import { applyTheme } from '../lib/theme';

/** Applies the signed-in person's saved theme, and follows the operating system while it is set to System. */
export default function ThemeSync() {
  const { state } = useAuth();
  const theme = state.status === 'signedIn' ? state.user.theme : null;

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
