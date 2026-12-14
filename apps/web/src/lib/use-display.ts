'use client';

import { useMemo } from 'react';
import { useAuth } from './auth';
import { DEFAULT_DISPLAY, formatDate, formatDateTime, type DisplayPrefs } from './display-format';

/** Date helpers bound to the signed-in person's timezone and date format. Display only. */
export function useDisplay() {
  const { state } = useAuth();
  const user = state.status === 'signedIn' ? state.user : null;
  const timezone = user?.timezone ?? DEFAULT_DISPLAY.timezone;
  const dateFormat = user?.dateFormat ?? DEFAULT_DISPLAY.dateFormat;
  return useMemo(() => {
    const prefs: DisplayPrefs = { timezone, dateFormat };
    return {
      prefs,
      date: (value: string | Date) => formatDate(value, prefs),
      dateTime: (value: string | Date) => formatDateTime(value, prefs),
    };
  }, [timezone, dateFormat]);
}
