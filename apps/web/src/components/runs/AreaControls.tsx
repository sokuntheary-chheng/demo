'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { NO_FILTERS, SORT_KEYS, type AreaFilters, type SortKey } from '../../lib/areaCells';

interface Props {
  sort: SortKey;
  filters: AreaFilters;
  khans: Array<{ code: string; name: string }>;
  /** False for runs made before the figures were stored: only the score can then be sorted and filtered. */
  hasCounts: boolean;
  onSort: (sort: SortKey) => void;
  onFilters: (filters: AreaFilters) => void;
}

const FIELD = 'mt-1 w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-sm';
const BUTTON = 'rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-semibold hover:bg-brand-soft';

export default function AreaControls({ sort, filters, khans, hasCounts, onSort, onFilters }: Props) {
  const t = useTranslations('Results.areas');
  const id = useId();
  const [open, setOpen] = useState(false);
  const active = Object.values(filters).filter((v) => v !== null).length;
  const changed = sort !== 'score' || Object.values(filters).some((v) => v !== null);
  const number = (text: string) => (text.trim() === '' || !Number.isFinite(Number(text)) ? null : Math.max(0, Number(text)));

  const numberField = (key: 'minScore' | 'minResidents' | 'maxCompetitors') => (
    <label htmlFor={`${id}-${key}`} className="text-xs font-semibold text-ink-soft">
      {t(`filters.${key}`)}
      <input
        id={`${id}-${key}`}
        type="number"
        min={0}
        inputMode="numeric"
        value={filters[key] ?? ''}
        onChange={(e) => onFilters({ ...filters, [key]: number(e.target.value) })}
        className={FIELD}
      />
    </label>
  );

  return (
    <fieldset className="mb-2">
      <legend className="sr-only">{t('controls')}</legend>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`${id}-sort`} className="flex min-w-0 flex-1 items-center gap-2 text-xs font-semibold text-ink-soft">
          <span className="shrink-0">{t('sortBy')}</span>
          <select
            id={`${id}-sort`}
            value={sort}
            onChange={(e) => onSort(e.target.value as SortKey)}
            className="w-full min-w-0 rounded-lg border border-line bg-surface px-2 py-1.5 text-sm font-normal text-ink"
          >
            {SORT_KEYS.filter((k) => hasCounts || k === 'score').map((k) => (
              <option key={k} value={k}>
                {t(`sort.${k}`)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" aria-expanded={open} aria-controls={`${id}-filters`} onClick={() => setOpen((v) => !v)} className={BUTTON}>
          {active ? t('filtersActive', { count: active }) : t('filtersButton')}
        </button>
        {changed && (
          <button
            type="button"
            onClick={() => {
              onSort('score');
              onFilters(NO_FILTERS);
            }}
            className={BUTTON}
          >
            {t('clear')}
          </button>
        )}
      </div>
      {open && (
        <div id={`${id}-filters`} className="mt-2 grid grid-cols-2 gap-2 rounded-xl border border-line bg-surface p-3">
          {numberField('minScore')}
          {hasCounts && (
            <>
              <label htmlFor={`${id}-khan`} className="text-xs font-semibold text-ink-soft">
                {t('filters.khan')}
                <select
                  id={`${id}-khan`}
                  value={filters.khan ?? ''}
                  onChange={(e) => onFilters({ ...filters, khan: e.target.value || null })}
                  className={FIELD}
                >
                  <option value="">{t('filters.anyKhan')}</option>
                  {khans.map((k) => (
                    <option key={k.code} value={k.code}>
                      {k.name}
                    </option>
                  ))}
                </select>
              </label>
              {numberField('minResidents')}
              {numberField('maxCompetitors')}
            </>
          )}
        </div>
      )}
    </fieldset>
  );
}
