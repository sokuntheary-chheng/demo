'use client';

import { RUN_STAGES, type RunResultsView, type RunStage, type RunView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link, useRouter } from '../../i18n/navigation';
import { ApiRequestError } from '../../lib/api';
import { useDisplay } from '../../lib/use-display';
import { useAnalysis, useCancelRun, useDuplicateRun, useRunLive, useRunResults } from '../../lib/queries';
import RunActionsMenu, { type RunActionError } from '../pages/RunActionsMenu';
import { Badge, ErrorBox, Spinner } from '../ui';
import ReportActions from './ReportActions';
import ResultsExplorer from './ResultsExplorer';

function Progress({ run }: { run: RunView }) {
  const t = useTranslations('Run');
  const cancel = useCancelRun();
  const current = run.stage ? RUN_STAGES.indexOf(run.stage as RunStage) : -1;
  return (
    <section aria-labelledby="run-progress" className="rounded-xl border border-line bg-surface p-5">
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

function ExistingCard({ existing }: { existing: NonNullable<RunResultsView['existing']> }) {
  const t = useTranslations('Run');
  const display = useDisplay();
  const n = (v: number | null | undefined) => (v === null || v === undefined ? '–' : display.number(v));
  const factors = useTranslations('Factors');
  const analysis = useAnalysis(existing.analysisId);
  const competitors = analysis.data?.context.competitors.slice(0, 5) ?? [];
  const warnings = analysis.data?.warnings ?? [];
  const tone = existing.confidence === 'high' ? 'teal' : existing.confidence === 'medium' ? 'amber' : 'danger';
  return (
    <section aria-labelledby="run-existing" className="rounded-xl border border-brand bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="run-existing" className="text-lg font-semibold">
            {t('existing.title')}
          </h2>
          {existing.khan && <p className="text-muted">{existing.khan}</p>}
        </div>
        <div className="text-right">
          <p className="text-4xl font-extrabold" aria-label={t('existing.scoreLabel', { score: existing.score ?? 0 })}>
            {existing.score ?? '–'}
            <span className="text-base font-normal text-muted"> / 100</span>
          </p>
          {existing.confidence && <Badge tone={tone}>{t(`confidence.${existing.confidence}`)}</Badge>}
        </div>
      </div>

      <dl className="mt-3 grid gap-3 sm:grid-cols-3">
        {[
          [t('existing.residents'), n(existing.residents)],
          [t('existing.competitors'), n(existing.competitors)],
          [t('existing.per10k'), n(existing.competitorsPer10k)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg bg-canvas p-3">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="text-xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="font-semibold text-teal">{t('existing.strengths')}</h3>
          {existing.strengths.length === 0 ? (
            <p className="text-muted">{t('existing.noneStrong')}</p>
          ) : (
            <ul className="list-disc pl-5">
              {existing.strengths.map((k) => (
                <li key={k}>{t('existing.strong', { factor: factors(k) })}</li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="font-semibold text-danger">{t('existing.weak')}</h3>
          {existing.weaknesses.length === 0 ? (
            <p className="text-muted">{t('existing.noneWeak')}</p>
          ) : (
            <ul className="list-disc pl-5">
              {existing.weaknesses.map((k) => (
                <li key={k}>{t('existing.weakPoint', { factor: factors(k) })}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {competitors.length > 0 && (
        <div className="mt-4">
          <h3 className="font-semibold">{t('existing.nearby')}</h3>
          <ul className="mt-1 grid gap-1">
            {competitors.map((c, i) => (
              <li key={`${c.name}-${i}`} className="flex justify-between gap-3">
                <span className="truncate">{c.name ?? t('existing.unnamed')}</span>
                <span className="text-muted">{t('existing.metres', { m: Math.round(c.distanceM) })}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-4 rounded-lg bg-canvas p-3 font-medium">
        {existing.betterAlternatives > 0
          ? t('existing.better', { n: existing.betterAlternatives, best: existing.bestAlternativeScore ?? 0 })
          : t('existing.holdsUp')}
      </p>

      {warnings.length > 0 && (
        <ul className="mt-3 list-disc pl-5 text-sm text-muted">
          {warnings.map((w) => (
            <li key={w.code + (w.factor ?? '')}>{w.message}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Results({ run }: { run: RunView }) {
  const t = useTranslations('Run');
  const display = useDisplay();
  const td = useTranslations('Dashboard');
  const router = useRouter();
  const [actionError, setActionError] = useState<RunActionError | null>(null);
  const results = useRunResults(run.id, true);
  const cells = run.summary.cells;
  const existing = results.data?.existing ?? null;
  return (
    <div className="space-y-4">
      <section aria-labelledby="run-done" className="rounded-xl border border-line bg-surface p-5">
        <div className="flex items-start justify-between gap-3">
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
          <RunActionsMenu
            run={run}
            vertical
            onError={setActionError}
            onArchived={() => router.push('/dashboard')}
            onDeleted={() => router.push('/dashboard')}
          />
        </div>
        {actionError && (
          <p role="alert" className="mt-2 text-danger">
            {actionError === 'quota' ? td('quotaUsed') : td('actionFailed')}
          </p>
        )}
        {cells && (
          <p className="mt-1 text-muted">
            {t('summary', {
              scored: display.number(cells.scored),
              kept: display.number(cells.kept),
              total: display.number(cells.total),
              top: run.summary.top ?? 0,
            })}
          </p>
        )}
        {run.bestScore !== null && (
          <p className="mt-1 font-semibold">{t('best', { score: Math.round(run.bestScore) })}</p>
        )}
      </section>

      {existing && <ExistingCard existing={existing} />}

      <ReportActions runId={run.id} />
      {results.isPending && <Spinner label={t('loadingSites')} />}
      {results.isError && <ErrorBox message={t('sitesFailed')} onRetry={() => void results.refetch()} />}
      {results.data && <ResultsExplorer run={run} results={results.data} />}
      <p className="text-xs text-muted">{t('nextPhase')}</p>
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
        <div className="rounded-xl border border-line bg-surface p-4">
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
            className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:bg-brand-soft disabled:opacity-60"
          >
            {t('editCopy')}
          </button>
        )}
        <Link
          href="/dashboard"
          className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:bg-brand-soft"
        >
          {t('toDashboard')}
        </Link>
      </div>
    </div>
  );
}
