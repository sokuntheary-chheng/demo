'use client';

import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { api } from '../../lib/api';
import { DATA_CLASSES } from '../../lib/limits';
import { useRunResults, useRuns } from '../../lib/queries';
import { useDisplay } from '../../lib/use-display';
import DataUsedCard from '../runs/DataUsedCard';
import Icon from '../shell/Icon';
import { ErrorBox, Spinner } from '../ui';

const CLASS_STYLE = {
  open: { bar: 'border-t-teal', chip: 'bg-teal-soft text-teal', icon: 'book' },
  calculated: { bar: 'border-t-brand', chip: 'bg-brand-soft text-brand-dark', icon: 'chart' },
  yours: { bar: 'border-t-amber', chip: 'bg-amber-soft text-amber', icon: 'users' },
} as const;

/** Where the numbers come from: the open datasets, and for a chosen analysis the versions and choices it was made with. */
export default function References() {
  const t = useTranslations('References');
  const data = useTranslations('Data');
  const help = useTranslations('Help');
  const params = useSearchParams();
  const linkedRun = params.get('run');
  const site = params.get('site');
  const display = useDisplay();
  const selectId = useId();
  const runs = useRuns({ status: 'done' });
  const archived = useRuns({ status: 'archived' });
  const [picked, setPicked] = useState(linkedRun ?? '');
  const linkedArchived = archived.data?.filter((r) => r.id === linkedRun) ?? [];
  const choices = [...(runs.data ?? []), ...linkedArchived];
  const run = choices.find((r) => r.id === picked) ?? choices[0];
  const results = useRunResults(run?.id ?? '', Boolean(run));
  const noRuns = runs.data?.length === 0 && choices.length === 0;
  const current = useQuery({ queryKey: ['datasets'], queryFn: api.datasets, enabled: noRuns });

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-6 lg:p-8">
      <div>
        <h1 className="text-3xl font-bold">{t('title')}</h1>
        <p className="mt-1 text-ink-soft">{t('subtitle')}</p>
      </div>

      <ul className="grid gap-3 md:grid-cols-3">
        {DATA_CLASSES.map((c) => {
          const style = CLASS_STYLE[c.key as keyof typeof CLASS_STYLE];
          return (
            <li key={c.key} className={`rounded-xl border border-t-4 border-line bg-surface p-4 ${style.bar}`}>
              <span aria-hidden className={`grid h-10 w-10 place-items-center rounded-full ${style.chip}`}>
                <Icon name={style.icon} />
              </span>
              <h2 className="mt-3 font-semibold">{data(`classes.${c.key}.name`)}</h2>
              <p className="mt-1 text-sm text-muted">{data(`classes.${c.key}.text`)}</p>
            </li>
          );
        })}
      </ul>

      {run && (
        <label htmlFor={selectId} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-4">
          <span className="font-semibold">{t('pick')}</span>
          <select
            id={selectId}
            value={run.id}
            onChange={(e) => setPicked(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm"
          >
            {choices.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} · {display.dateTime(r.completedAt ?? r.createdAt)}
              </option>
            ))}
          </select>
          <Link href={`/analyses/${run.id}`} className="text-sm font-semibold text-brand hover:underline">
            {t('openAnalysis')}
          </Link>
        </label>
      )}

      {(runs.isPending || (run && results.isPending) || (noRuns && current.isPending)) && <Spinner label={t('loading')} />}
      {(runs.isError || results.isError || current.isError) && (
        <ErrorBox
          message={t('failed')}
          onRetry={() => void (runs.isError ? runs.refetch() : results.isError ? results.refetch() : current.refetch())}
        />
      )}

      {run && results.data && (
        <>
          <DataUsedCard run={run} results={results.data} />
          <Link
            href={`/help?kind=data_error&run=${run.id}${site && run.id === linkedRun ? `&analysis=${site}` : ''}`}
            className="inline-block text-sm font-semibold text-brand hover:underline"
          >
            {help('reportLink')}
          </Link>
        </>
      )}
      <p className="text-xs text-muted">{t('sangkatCredit')}</p>

      {noRuns && current.data && (
        <>
          <p className="text-sm text-muted">{t('noRuns')}</p>
          <DataUsedCard
            provenance={current.data.map((d) => ({ ...d, retrievedAt: d.retrievedAt.slice(0, 10) }))}
          />
        </>
      )}
    </div>
  );
}
