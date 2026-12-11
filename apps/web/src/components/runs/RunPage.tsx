'use client';

import { RUN_STAGES, type RunStage, type RunView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { Link, useRouter } from '../../i18n/navigation';
import { ApiRequestError } from '../../lib/api';
import { useCancelRun, useDuplicateRun, useRunLive, useRunResults } from '../../lib/queries';
import { Badge, ErrorBox, Spinner } from '../ui';

function Progress({ run }: { run: RunView }) {
  const t = useTranslations('Run');
  const cancel = useCancelRun();
  const current = run.stage ? RUN_STAGES.indexOf(run.stage as RunStage) : -1;
  return (
    <section aria-labelledby="run-progress" className="rounded-xl border border-line bg-white p-5">
      <h2 id="run-progress" className="text-lg font-semibold">
        {run.status === 'queued' ? t('queued') : t('running')}
      </h2>
      <div
        role="progressbar"
        aria-label={t('progressLabel')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={run.progress}
        className="mt-3 h-3 overflow-hidden rounded-full bg-canvas"
      >
        <div className="h-full bg-brand transition-all" style={{ width: `${run.progress}%` }} />
      </div>
      <p className="mt-1 text-sm text-muted">{t('percent', { percent: run.progress })}</p>
      <ol className="mt-4 grid gap-1">
        {RUN_STAGES.map((stage, i) => {
          const state = i < current ? 'done' : i === current ? 'active' : 'todo';
          return (
            <li
              key={stage}
              aria-current={state === 'active' ? 'step' : undefined}
              className={`flex items-center gap-2 ${state === 'todo' ? 'text-muted' : ''}`}
            >
              <span aria-hidden className="w-5 text-center">
                {state === 'done' ? '✓' : state === 'active' ? '●' : '○'}
              </span>
              <span className={state === 'active' ? 'font-semibold' : ''}>{t(`stages.${stage}`)}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-4 rounded-lg bg-canvas p-3 text-muted">{t('leave')}</p>
      <button
        type="button"
        disabled={cancel.isPending}
        onClick={() => cancel.mutate(run.id)}
        className="mt-3 rounded-lg border border-danger/40 px-4 py-2 font-semibold text-danger hover:bg-danger-soft disabled:opacity-60"
      >
        {t('cancel')}
      </button>
    </section>
  );
}

function Results({ run }: { run: RunView }) {
  const t = useTranslations('Run');
  const results = useRunResults(run.id, true);
  const cells = run.summary.cells;
  return (
    <div className="space-y-4">
      <section aria-labelledby="run-done" className="rounded-xl border border-line bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="run-done" className="text-lg font-semibold">
            {t('done')}
          </h2>
          {run.summary.coverage && (
            <Badge
              tone={run.summary.coverage === 'high' ? 'teal' : run.summary.coverage === 'medium' ? 'amber' : 'danger'}
            >
              {t(`coverage.${run.summary.coverage}`)}
            </Badge>
          )}
        </div>
        {cells && (
          <p className="mt-1 text-muted">
            {t('summary', {
              scored: cells.scored.toLocaleString(),
              kept: cells.kept.toLocaleString(),
              total: cells.total.toLocaleString(),
              top: run.summary.top ?? 0,
            })}
          </p>
        )}
        {run.bestScore !== null && (
          <p className="mt-1 font-semibold">{t('best', { score: Math.round(run.bestScore) })}</p>
        )}
      </section>

      <section aria-labelledby="run-sites" className="rounded-xl border border-line bg-white p-5">
        <h2 id="run-sites" className="text-lg font-semibold">
          {t('sitesTitle')}
        </h2>
        {results.isPending && <Spinner label={t('loadingSites')} />}
        {results.isError && <ErrorBox message={t('sitesFailed')} onRetry={() => void results.refetch()} />}
        {results.data && (
          <table className="mt-2 w-full text-left">
            <thead>
              <tr className="text-xs uppercase text-muted">
                <th className="py-1 pr-3">{t('col.rank')}</th>
                <th className="py-1 pr-3">{t('col.area')}</th>
                <th className="py-1 pr-3">{t('col.place')}</th>
                <th className="py-1 pr-3">{t('col.score')}</th>
                <th className="py-1">{t('col.confidence')}</th>
              </tr>
            </thead>
            <tbody>
              {results.data.sites.map((s) => (
                <tr key={s.analysisId} className="border-t border-line">
                  <td className="py-1.5 pr-3 font-semibold">{s.rank}</td>
                  <td className="py-1.5 pr-3">{s.khan ?? '–'}</td>
                  <td className="py-1.5 pr-3 text-xs text-muted">
                    {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                  </td>
                  <td className="py-1.5 pr-3 font-semibold">{s.score ?? '–'}</td>
                  <td className="py-1.5">
                    {s.confidence ? (
                      <Badge tone={s.confidence === 'high' ? 'teal' : s.confidence === 'medium' ? 'amber' : 'danger'}>
                        {t(`confidence.${s.confidence}`)}
                      </Badge>
                    ) : (
                      '–'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-3 text-xs text-muted">{t('nextPhase')}</p>
      </section>
    </div>
  );
}

export default function RunPage({ id }: { id: string }) {
  const t = useTranslations('Run');
  const router = useRouter();
  const run = useRunLive(id);
  const duplicate = useDuplicateRun();

  useEffect(() => {
    if (run.data?.status === 'draft') router.replace(`/analyses/${id}/edit`);
  }, [run.data?.status, id, router]);

  if (run.isPending)
    return (
      <div className="p-6">
        <Spinner label={t('loading')} />
      </div>
    );
  if (run.isError || !run.data) {
    const missing = run.error instanceof ApiRequestError && run.error.status === 404;
    return (
      <div className="mx-auto max-w-xl space-y-3 p-6">
        <ErrorBox
          message={missing ? t('notFound') : t('loadFailed')}
          onRetry={missing ? undefined : () => void run.refetch()}
        />
        <Link href="/dashboard" className="font-semibold text-brand">
          {t('toDashboard')}
        </Link>
      </div>
    );
  }
  const data = run.data;
  const active = data.status === 'queued' || data.status === 'running';

  async function editCopy() {
    const copy = await duplicate.mutateAsync(id).catch(() => null);
    if (copy) router.push(`/analyses/${copy.id}/edit?step=1`);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{data.businessTypeName}</p>
          <h1 className="text-2xl font-bold">{data.name}</h1>
        </div>
        <Badge
          tone={data.status === 'done' ? 'teal' : data.status === 'failed' ? 'danger' : active ? 'amber' : 'neutral'}
        >
          {t(`status.${data.status}`)}
        </Badge>
      </div>

      {active && <Progress run={data} />}
      {data.status === 'done' && <Results run={data} />}
      {data.status === 'failed' && (
        <div role="alert" className="rounded-xl border border-danger/30 bg-danger-soft p-4 text-danger">
          <p className="font-semibold">{t('failed')}</p>
          <p>{t(`errors.${data.errorCode ?? 'internal_error'}`)}</p>
          <p className="mt-1 text-sm">{t('noQuotaUsed')}</p>
        </div>
      )}
      {data.status === 'cancelled' && (
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="font-semibold">{t('cancelled')}</p>
          <p className="text-sm text-muted">{t('noQuotaUsed')}</p>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {!active && (
          <button
            type="button"
            disabled={duplicate.isPending}
            onClick={() => void editCopy()}
            className="rounded-lg border border-line bg-white px-4 py-2 font-semibold hover:bg-brand-soft disabled:opacity-60"
          >
            {t('editCopy')}
          </button>
        )}
        <Link
          href="/dashboard"
          className="rounded-lg border border-line bg-white px-4 py-2 font-semibold hover:bg-brand-soft"
        >
          {t('toDashboard')}
        </Link>
      </div>
    </div>
  );
}
