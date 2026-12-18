'use client';

import { useLocale } from 'next-intl';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { getPathname, Link } from '../../i18n/navigation';
import type { Locale } from '../../i18n/routing';
import { useSignUpOpen } from '../../lib/queries';

export type AuthMode = 'login' | 'register';

interface AuthModalValue {
  mode: AuthMode | null;
  next?: string;
  open: (mode: AuthMode) => void;
  close: () => void;
}

const AuthModalContext = createContext<AuthModalValue | null>(null);
const InModalContext = createContext(false);

export const InAuthModalProvider = InModalContext.Provider;

export function useAuthModal(): AuthModalValue | null {
  return useContext(AuthModalContext);
}

export function useInAuthModal(): boolean {
  return useContext(InModalContext);
}

function modeFromPath(path: string): AuthMode | null {
  if (/\/login\/?$/.test(path)) return 'login';
  if (/\/register\/?$/.test(path)) return 'register';
  return null;
}

/**
 * Holds the sign-in / create-account popup of the landing page. The address bar follows the popup with
 * history.pushState, so /login and /register still work as links and the page behind never reloads.
 */
export function AuthModalProvider({
  initial,
  next,
  children,
}: {
  initial: AuthMode | null;
  next?: string;
  children: ReactNode;
}) {
  const locale = useLocale() as Locale;
  const [mode, setMode] = useState<AuthMode | null>(initial);
  const [nextTarget, setNextTarget] = useState(next);

  const move = useCallback(
    (target: AuthMode | null) => {
      setMode(target);
      setNextTarget(undefined);
      window.history.pushState(null, '', getPathname({ href: target ? `/${target}` : '/', locale }));
    },
    [locale],
  );

  useEffect(() => {
    const onPop = () => setMode(modeFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const value = useMemo<AuthModalValue>(
    () => ({ mode, next: nextTarget, open: move, close: () => move(null) }),
    [mode, nextTarget, move],
  );
  return <AuthModalContext.Provider value={value}>{children}</AuthModalContext.Provider>;
}

/** A link to /login or /register that opens the popup when the landing page is showing, and navigates elsewhere. */
export function AuthLink({
  mode,
  className,
  children,
  onClick,
}: {
  mode: AuthMode;
  className?: string;
  children: ReactNode;
  onClick?: () => void;
}) {
  const modal = useAuthModal();
  const signUpOpen = useSignUpOpen();
  const target: AuthMode = mode === 'register' && !signUpOpen ? 'login' : mode;
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.();
    if (!modal || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    modal.open(target);
  };
  return (
    <Link href={`/${target}`} className={className} onClick={handle}>
      {children}
    </Link>
  );
}
