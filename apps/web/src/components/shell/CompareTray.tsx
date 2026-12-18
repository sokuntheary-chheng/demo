'use client';

import { DEFAULT_MAX_COMPARE } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from '../../i18n/navigation';
import { useAnalysis, useSubscription } from '../../lib/queries';

const STORAGE_KEY = 'w2o-compare';

interface CompareValue {
  ids: string[];
  has: (id: string) => boolean;
  full: boolean;
  max: number;
  toggle: (id: string) => void;
  remove: (id: string) => void;
  clear: () => void;
}

const CompareContext = createContext<CompareValue | null>(null);

/** The sites picked for comparison. They follow the user between pages and last for the browser tab. */
export function CompareProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<string[]>([]);
  const MAX_COMPARE = useSubscription().data?.plan.compareLimit ?? DEFAULT_MAX_COMPARE;

  useEffect(() => {
    try {
      const stored = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? '[]') as unknown;
      if (Array.isArray(stored)) setIds(stored.filter((x): x is string => typeof x === 'string').slice(0, MAX_COMPARE));
    } catch {
      setIds([]);
    }
  }, [MAX_COMPARE]);

  const save = useCallback((next: string[]) => {
    setIds(next);
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage can be blocked; the selection then lasts until the page is left */
    }
  }, []);

  const value = useMemo<CompareValue>(
    () => ({
      ids,
      has: (id) => ids.includes(id),
      full: ids.length >= MAX_COMPARE,
      max: MAX_COMPARE,
      toggle: (id) =>
        save(ids.includes(id) ? ids.filter((x) => x !== id) : ids.length < MAX_COMPARE ? [...ids, id] : ids),
      remove: (id) => save(ids.filter((x) => x !== id)),
      clear: () => save([]),
    }),
    [ids, save, MAX_COMPARE],
  );
  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare(): CompareValue {
  const value = useContext(CompareContext);
  if (!value) throw new Error('useCompare must be used inside CompareProvider');
  return value;
}

function Chip({ id }: { id: string }) {
  const t = useTranslations('Compare.tray');
  const { remove } = useCompare();
  const analysis = useAnalysis(id);
  const name = analysis.data?.label ?? t('site');
  return (
    <li className="flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1 font-medium">
      {name}
      <button
        type="button"
        onClick={() => remove(id)}
        aria-label={t('removeOne', { name })}
        className="ml-1 font-bold text-brand"
      >
        ✕
      </button>
    </li>
  );
}

/** A bar at the bottom of the app that shows the picked sites and opens the comparison. */
export default function CompareTray() {
  const t = useTranslations('Compare.tray');
  const { ids, clear, max } = useCompare();
  if (ids.length === 0) return null;
  const ready = ids.length >= 2;
  return (
    <aside
      aria-label={t('label')}
      className="fixed bottom-3 left-1/2 z-[1500] flex w-[min(96vw,760px)] -translate-x-1/2 flex-wrap items-center gap-3 rounded-xl border border-brand bg-surface p-3 shadow-lg"
    >
      <p className="font-semibold">{t('count', { count: ids.length, max })}</p>
      <ul className="flex flex-wrap gap-2">
        {ids.map((id) => (
          <Chip key={id} id={id} />
        ))}
      </ul>
      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          onClick={clear}
          className="rounded-lg border border-line px-3 py-1.5 font-semibold hover:bg-canvas"
        >
          {t('clear')}
        </button>
        {ready ? (
          <Link
            href="/compare"
            className="rounded-lg bg-brand px-4 py-1.5 font-semibold text-white hover:bg-brand-dark"
          >
            {t('compare')}
          </Link>
        ) : (
          <span className="text-muted">{t('needTwo')}</span>
        )}
      </div>
    </aside>
  );
}
