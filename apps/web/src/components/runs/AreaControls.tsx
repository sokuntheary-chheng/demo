'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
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

export default function AreaControls({ sort, filters, khans, hasCounts, onSort, onFilters }: Props) {
  const t = useTranslations('Results.areas');
  const id = useId();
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
    <fieldset className="mb-2 grid grid-cols-2 gap-2 rounded-xl border border-line bg-surface p-3">
      <legend className="sr-only">{t('controls')}</legend>
      <label htmlFor={`${id}-sort`} className="text-xs font-semibold text-ink-soft">
        {t('sortBy')}
        <select id={`${id}-sort`} value={sort} onChange={(e) => onSort(e.target.value as SortKey)} className={FIELD}>
          {SORT_KEYS.filter((k) => hasCounts || k === 'score').map((k) => (
            <option key={k} value={k}>
              {t(`sort.${k}`)}
            </option>
          ))}
        </select>
      </label>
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
      {changed && (
        <button
          type="button"
          onClick={() => {
            onSort('score');
            onFilters(NO_FILTERS);
          }}
          className="self-end rounded-lg border border-line px-3 py-1.5 text-sm font-semibold hover:bg-brand-soft"
        >
          {t('clear')}
        </button>
      )}
    </fieldset>
  );
}
