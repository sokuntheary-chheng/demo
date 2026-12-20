'use client';

import { useEffect } from 'react';
import { authApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';

const STAY_EVERY_MS = 60_000;

/**
 * A shared demo account is held by one visitor at a time, so it must not stay held after they leave. While the page is
 * visible this keeps the session at full length; when the page is closed or hidden (another app, a locked phone) it tells
 * the server, which ends the session after a short grace so a reload still works.
 */
export default function DemoPresence() {
  const { state } = useAuth();
  const isDemo = state.status === 'signedIn' && state.user.isDemo;

  useEffect(() => {
    if (!isDemo) return;
    const stay = () => void authApi.demoStay().catch(() => undefined);
    const leave = (reason: 'closing' | 'hidden') => void authApi.demoLeave(reason).catch(() => undefined);
    const onVisibility = () => (document.visibilityState === 'hidden' ? leave('hidden') : stay());
    const onPageHide = () => leave('closing');

    stay();
    const timer = setInterval(() => document.visibilityState === 'visible' && stay(), STAY_EVERY_MS);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', stay);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', stay);
    };
  }, [isDemo]);

  return null;
}
