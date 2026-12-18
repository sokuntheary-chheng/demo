'use client';

import { useEffect } from 'react';
import { useRouter } from '../../i18n/navigation';
import { useAuth } from '../../lib/auth';

/** Sign-in pages send an already signed-in user on to the app. */
export function useRedirectIfSignedIn(next = '/dashboard') {
  const { state } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (state.status !== 'signedIn') return;
    router.replace(state.user.onboarded ? next : '/onboarding');
  }, [state, router, next]);
}
