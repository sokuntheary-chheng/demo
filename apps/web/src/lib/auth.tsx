'use client';

import type { SessionUser } from '@where2open/contracts';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { authApi } from './api';

type AuthState =
  { status: 'loading' } | { status: 'anonymous'; loggedOut?: boolean } | { status: 'signedIn'; user: SessionUser };

interface AuthValue {
  state: AuthState;
  signIn: (email: string, password: string) => Promise<SessionUser>;
  signInDemo: (account?: string) => Promise<SessionUser>;
  signOut: () => Promise<void>;
  setUser: (user: SessionUser) => void;
}

/** Local development only: both variables are read from .env, and the check on NODE_ENV removes this from a production build. */
function devLogin(): { email: string; password: string } | null {
  if (process.env.NODE_ENV !== 'development') return null;
  const email = process.env.NEXT_PUBLIC_DEV_LOGIN_EMAIL;
  const password = process.env.NEXT_PUBLIC_DEV_LOGIN_PASSWORD;
  return email && password ? { email, password } : null;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  useEffect(() => {
    let live = true;
    authApi
      .me()
      .then((user) => live && setState({ status: 'signedIn', user }))
      .catch(async () => {
        const dev = devLogin();
        if (dev) {
          try {
            const user = await authApi.login(dev);
            if (live) setState({ status: 'signedIn', user });
            return;
          } catch {
            if (live) setState({ status: 'anonymous' });
            return;
          }
        }
        if (live) setState({ status: 'anonymous' });
      });
    return () => {
      live = false;
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const user = await authApi.login({ email, password });
    setState({ status: 'signedIn', user });
    return user;
  }, []);

  const signInDemo = useCallback(async (account?: string) => {
    const user = await authApi.demoLogin(account);
    setState({ status: 'signedIn', user });
    return user;
  }, []);

  const signOut = useCallback(async () => {
    await authApi.logout().catch(() => undefined);
    setState({ status: 'anonymous', loggedOut: true });
  }, []);

  const setUser = useCallback((user: SessionUser) => setState({ status: 'signedIn', user }), []);

  const value = useMemo(
    () => ({ state, signIn, signInDemo, signOut, setUser }),
    [state, signIn, signInDemo, signOut, setUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
