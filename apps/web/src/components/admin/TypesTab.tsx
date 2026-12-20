'use client';

import { BUSINESS_TYPE_NOTE_MIN, type AdminBusinessTypeRow } from '@where2open/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ApiRequestError, adminApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { Badge, ErrorBox, Spinner } from '../ui';

function TypeCard({ row }: { row: AdminBusinessTypeRow }) {
  const t = useTranslations() as Translate;
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const turningOn = !row.isActive;
  const change = useMutation({
    mutationFn: () => adminApi.setBusinessTypeActive(row.slug, { active: turningOn, ...(turningOn ? { note: note.trim() } : {}) }),
    onSuccess: () => {
      setOpen(false);
      setNote('');
      setError(null);
      void client.invalidateQueries({ queryKey: ['admin', 'business-types'] });
      void client.invalidateQueries({ queryKey: ['business-types'] });
    },
    onError: (e) => {
      const code = e instanceof ApiRequestError ? e.code : '';
      setError(
        ['business_type_not_mapped', 'last_active_type', 'last_tuned_type'].includes(code)
          ? t(`Admin.types.errors.${code}`)
          : t('Admin.types.errors.failed'),
      );
    },
  });
  const noteTooShort = turningOn && note.trim().length < BUSINESS_TYPE_NOTE_MIN;
  const status = !row.isActive ? 'off' : row.isTuned ? 'tuned' : 'preview';
  const idBase = `type-${row.slug}`;

  return (
    <li className="rounded-xl border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 font-semibold">{row.name}</p>
        <Badge tone={status === 'tuned' ? 'teal' : status === 'preview' ? 'amber' : 'neutral'}>
          {t(`Admin.types.status.${status}`)}
        </Badge>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${idBase}-form`}
          onClick={() => {
            setOpen((v) => !v);
            setError(null);
          }}
          className="rounded-lg border border-line bg-surface px-3 py-1 text-sm font-semibold hover:bg-brand-soft"
        >
          {turningOn ? t('Admin.types.enable') : t('Admin.types.disable')}
          <span className="sr-only"> {row.name}</span>
        </button>
      </div>
      <p className="mt-1 text-sm text-muted">
        {t('Admin.types.places', { competitors: row.competitorPlaceTypes, drivers: row.driverPlaceTypes })}
      </p>
      {row.lastChange && (
        <p className="mt-1 text-sm text-ink-soft">
          {t(row.lastChange.action === 'enabled' ? 'Admin.types.lastOn' : 'Admin.types.lastOff', {
            date: row.lastChange.at.slice(0, 10),
          })}
          {row.lastChange.note ? ` “${row.lastChange.note}”` : ''}
        </p>
      )}
      {open && (
        <form
          id={`${idBase}-form`}
          className="mt-3 grid gap-2 rounded-lg bg-canvas p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!noteTooShort) change.mutate();
          }}
        >
          {turningOn ? (
            <>
              <p className="text-sm text-ink-soft">{t('Admin.types.checklist')}</p>
              <label htmlFor={`${idBase}-note`} className="text-sm font-semibold">
                {t('Admin.types.noteLabel', { min: BUSINESS_TYPE_NOTE_MIN })}
              </label>
              <textarea
                id={`${idBase}-note`}
                rows={3}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                aria-describedby={`${idBase}-help`}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2"
              />
              <p id={`${idBase}-help`} className="text-xs text-muted">
                {t('Admin.types.noteHelp')} {t('Admin.types.referencesWarning')}
              </p>
            </>
          ) : (
            <p className="text-sm text-ink-soft">{t('Admin.types.disableHelp')}</p>
          )}
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={change.isPending || noteTooShort}
              className="rounded-lg bg-brand px-4 py-1.5 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
            >
              {turningOn ? t('Admin.types.confirmOn') : t('Admin.types.confirmOff')}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg border border-line bg-surface px-4 py-1.5 font-semibold hover:bg-brand-soft"
            >
              {t('Admin.types.cancel')}
            </button>
          </div>
        </form>
      )}
    </li>
  );
}

export default function TypesTab() {
  const t = useTranslations() as Translate;
  const query = useQuery({ queryKey: ['admin', 'business-types'], queryFn: adminApi.businessTypes });
  const groups = new Map<string, AdminBusinessTypeRow[]>();
  for (const row of query.data ?? []) {
    const key = row.group ?? 'other';
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return (
    <div className="space-y-4">
      <section className="space-y-1">
        <h2 className="text-lg font-semibold">{t('Admin.types.title')}</h2>
        <p className="text-sm text-muted">{t('Admin.types.intro')}</p>
      </section>
      {query.isPending && <Spinner label={t('Admin.loading')} />}
      {query.isError && <ErrorBox message={t('Admin.failed')} onRetry={() => query.refetch()} />}
      {[...groups.entries()].map(([group, rows]) => (
        <section key={group} aria-labelledby={`group-${group}`} className="space-y-2">
          <h3 id={`group-${group}`} className="text-sm font-bold uppercase tracking-wide text-ink-soft">
            {group === 'other' ? t('Admin.types.other') : t(`Wizard.groups.${group}`)}
          </h3>
          <ul className="grid gap-2">
            {rows.map((row) => (
              <TypeCard key={row.slug} row={row} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
