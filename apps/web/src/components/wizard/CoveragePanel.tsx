'use client';

import type { CoverageDataset, CoverageLevel } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useCandidatePreview, useCoverage } from '../../lib/queries';
import { useDisplay } from '../../lib/use-display';
import { Badge, ErrorBox, Spinner } from '../ui';

const LEVEL_TONE: Record<CoverageLevel, 'teal' | 'amber' | 'danger'> = { high: 'teal', medium: 'amber', low: 'danger' };
const STATUS_TONE = { ok: 'teal', thin: 'amber', missing: 'danger' } as const;

function Row({ d }: { d: CoverageDataset }) {
  const t = useTranslations('Coverage');
  const display = useDisplay();
  return (
    <tr className="border-t border-line">
      <th scope="row" className="py-1.5 pr-3 text-left font-medium">
        {t(`datasets.${d.key}`)}
      </th>
      <td className="py-1.5 pr-3">
        {d.status === 'missing' ? '–' : t(`units.${d.unit}`, { count: display.number(d.count) })}
      </td>
      <td className="py-1.5 pr-3">
        <Badge tone={STATUS_TONE[d.status]}>{t(`status.${d.status}`)}</Badge>
      </td>
      <td className="py-1.5 text-xs text-muted">
        {[d.licence, d.retrievedAt ? d.retrievedAt.slice(0, 10) : null].filter(Boolean).join(' · ')}
      </td>
    </tr>
  );
}

export default function CoveragePanel({ districtId, businessTypeId }: { districtId?: string; businessTypeId: string }) {
  const t = useTranslations('Coverage');
  const display = useDisplay();
  const coverage = useCoverage({ districtId, businessTypeId });
  const grid = useCandidatePreview({ districtId });

  return (
    <section aria-labelledby="coverage-title" className="rounded-lg border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="coverage-title" className="font-semibold">
          {t('title')}
        </h2>
        {coverage.data && <Badge tone={LEVEL_TONE[coverage.data.level]}>{t(`level.${coverage.data.level}`)}</Badge>}
      </div>

      {coverage.isPending && (
        <div className="mt-2">
          <Spinner label={t('checking')} />
        </div>
      )}
      {coverage.isError && (
        <div className="mt-2">
          <ErrorBox message={t('failed')} onRetry={() => void coverage.refetch()} />
        </div>
      )}
      {coverage.data && (
        <>
          <p className="mt-1 text-muted" role="status">
            {t('summary', { area: coverage.data.area.name, km2: display.number(coverage.data.area.areaKm2) })}
          </p>
          <table className="mt-2 w-full text-left">
            <thead className="sr-only">
              <tr>
                <th>{t('col.dataset')}</th>
                <th>{t('col.amount')}</th>
                <th>{t('col.status')}</th>
                <th>{t('col.source')}</th>
              </tr>
            </thead>
            <tbody>
              {coverage.data.datasets.map((d) => (
                <Row key={d.key} d={d} />
              ))}
            </tbody>
          </table>
          {coverage.data.missing.length > 0 && (
            <p role="alert" className="mt-2 rounded-lg bg-amber-soft p-2">
              {t('missing', { list: coverage.data.missing.map((k) => t(`datasets.${k}`)).join(', ') })}
            </p>
          )}
          <ul className="mt-2 list-disc pl-5 text-xs text-muted">
            {coverage.data.notes.map((n) => (
              <li key={n}>{t(`notes.${n}`)}</li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-3 border-t border-line pt-2">
        <h3 className="font-medium">{t('grid.title')}</h3>
        {grid.isPending && <Spinner label={t('grid.building')} />}
        {grid.isError && <p className="text-muted">{t('grid.failed')}</p>}
        {grid.data && (
          <p className="text-muted">
            {t('grid.body', {
              kept: display.number(grid.data.kept),
              total: display.number(grid.data.total),
              water: display.number(grid.data.water),
              noRoad: display.number(grid.data.noRoad),
              cell: grid.data.cellM,
              access: grid.data.accessM,
            })}
            {!grid.data.waterChecked && ` ${t('grid.noWater')}`}
          </p>
        )}
      </div>
    </section>
  );
}
