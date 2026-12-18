'use client';

import { useTranslations } from 'next-intl';
import { Link, useRouter } from '../../i18n/navigation';
import { reportsApi } from '../../lib/api';
import { useDeleteReport, useReport, useReportsForRun } from '../../lib/queries';
import ConfirmDialog from '../ConfirmDialog';
import { Badge, ErrorBox, Spinner } from '../ui';
import ReportView from './ReportView';
import SharePanel from './SharePanel';

export function ReportPage({ id }: { id: string }) {
  const t = useTranslations('Report');
  const router = useRouter();
  const report = useReport(id);
  const remove = useDeleteReport();
  const versions = useReportsForRun(report.data?.run.id ?? '');

  if (report.isPending)
    return (
      <div className="p-6">
        <Spinner label={t('loading')} />
      </div>
    );
  if (report.isError || !report.data) {
    return (
      <div className="mx-auto max-w-xl space-y-3 p-6">
        <ErrorBox message={t('notFound')} />
        <Link href="/reports" className="font-semibold text-brand">
          {t('toReports')}
        </Link>
      </div>
    );
  }
  const data = report.data;
  const others = (versions.data ?? []).filter((v) => v.id !== id);

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <Link href="/reports" className="text-sm font-semibold text-brand">
        ← {t('toReports')}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{data.title}</h1>
          <p className="text-muted">
            <Badge tone="brand">{t('version', { version: data.version })}</Badge>{' '}
            {t('generated', { date: data.generatedAt.slice(0, 10) })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={reportsApi.pdfUrl(id)}
            download
            className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark"
          >
            {t('downloadPdf')}
          </a>
          <a
            href={reportsApi.csvUrl(id)}
            download
            className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:bg-brand-soft"
          >
            {t('downloadCsv')}
          </a>
          <ConfirmDialog
            trigger={t('delete.trigger')}
            title={t('delete.title')}
            body={t('delete.body')}
            confirmLabel={t('delete.confirm')}
            cancelLabel={t('delete.keep')}
            busy={remove.isPending}
            onConfirm={async () => {
              await remove.mutateAsync(id).catch(() => undefined);
              router.push('/reports');
            }}
          />
        </div>
      </div>
      <p className="rounded-lg bg-canvas p-3 text-sm text-muted">{t('frozenNote')}</p>

      {others.length > 0 && (
        <p className="text-sm">
          {t('otherVersions')}{' '}
          {others.map((v) => (
            <Link key={v.id} href={`/reports/${v.id}`} className="mr-2 font-semibold text-brand">
              v{v.version}
            </Link>
          ))}
        </p>
      )}

      <ReportView report={data} />
      <SharePanel reportId={id} />
      <p>
        <Link href={`/analyses/${data.run.id}`} className="font-semibold text-brand">
          {t('toAnalysis')}
        </Link>
      </p>
    </div>
  );
}
