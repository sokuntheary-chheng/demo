'use client';

import { useMemo } from 'react';
import { useAuth } from './auth';
import { DEFAULT_DISPLAY, formatDate, formatDateTime, formatNumber } from './display-format';

/** Date and number helpers bound to the signed-in person's preferences. Display only. */
export function useDisplay() {
  const { state } = useAuth();
  const user = state.status === 'signedIn' ? state.user : null;
  const timezone = user?.timezone ?? DEFAULT_DISPLAY.timezone;
  const dateFormat = user?.dateFormat ?? DEFAULT_DISPLAY.dateFormat;
  const numberFormat = user?.numberFormat ?? DEFAULT_DISPLAY.numberFormat;
  return useMemo(() => {
    const prefs = { timezone, dateFormat, numberFormat };
    return {
      prefs,
      date: (value: string | Date) => formatDate(value, prefs),
      dateTime: (value: string | Date) => formatDateTime(value, prefs),
      number: (value: number, options?: Intl.NumberFormatOptions) => formatNumber(value, numberFormat, options),
    };
  }, [timezone, dateFormat, numberFormat]);
}
