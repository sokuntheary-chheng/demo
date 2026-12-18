'use client';

import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { reportsApi } from '../../lib/api';
import { useSharedReport } from '../../lib/queries';
import { Badge, ErrorBox, Spinner } from '../ui';
import ReportView from './ReportView';

export default function SharedReportPage({ token }: { token: string }) {
  const t = useTranslations('Report');
  const shared = useSharedReport(token);

  if (shared.isPending)
    return (
      <div className="p-6">
        <Spinner label={t('loading')} />
      </div>
    );
  if (shared.isError || !shared.data) {
    return (
      <div className="mx-auto max-w-xl space-y-3 p-6">
        <ErrorBox message={t('sharedInvalid')} />
        <Link href="/dashboard" className="font-semibold text-brand">
          {t('toDashboard')}
        </Link>
      </div>
    );
  }
  const { report, sharedBy, sharedAt } = shared.data;
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <div className="rounded-xl border border-brand bg-brand-soft p-4">
        <p className="font-semibold">{t('sharedBy', { name: sharedBy, date: sharedAt.slice(0, 10) })}</p>
        <p className="text-sm text-ink-soft">{t('sharedReadOnly')}</p>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{report.title}</h1>
          <p className="text-muted">
            <Badge tone="brand">{t('version', { version: report.version })}</Badge>{' '}
            {t('generated', { date: report.generatedAt.slice(0, 10) })}
          </p>
        </div>
        <a
          href={reportsApi.sharedPdfUrl(token)}
          download
          className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark"
        >
          {t('downloadPdf')}
        </a>
      </div>
      <ReportView report={report} />
    </div>
  );
}
