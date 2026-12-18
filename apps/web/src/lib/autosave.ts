'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/**
 * Saves `value` a moment after it stops changing, only when it differs from the last saved copy.
 * The value passed in at the start counts as already saved.
 */
export function useAutosave<T>(value: T, enabled: boolean, save: (value: T) => Promise<unknown>, delayMs = 800) {
  const [status, setStatus] = useState<SaveStatus>('idle');
  const lastSaved = useRef(JSON.stringify(value));
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    if (!enabled) return;
    const json = JSON.stringify(value);
    if (json === lastSaved.current) return;
    const timer = setTimeout(async () => {
      setStatus('saving');
      try {
        await saveRef.current(value);
        lastSaved.current = json;
        setStatus('saved');
      } catch {
        setStatus('error');
      }
    }, delayMs);
    return () => clearTimeout(timer);
  }, [value, enabled, delayMs]);

  const markSaved = useCallback((saved: T) => {
    lastSaved.current = JSON.stringify(saved);
    setStatus('saved');
  }, []);

  return { status, markSaved };
}
