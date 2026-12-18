'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link, useRouter } from '../../i18n/navigation';
import { ApiRequestError } from '../../lib/api';
import { useCreateReport, useReportsForRun } from '../../lib/queries';
import { Section } from '../ui';

/** Makes a new version of the report for a finished analysis and lists the ones that already exist. */
export default function ReportActions({ runId }: { runId: string }) {
  const t = useTranslations('Report.actions');
  const router = useRouter();
  const reports = useReportsForRun(runId);
  const create = useCreateReport();
  const [error, setError] = useState<string | null>(null);

  async function make() {
    setError(null);
    try {
      const report = await create.mutateAsync(runId);
      router.push(`/reports/${report.id}`);
    } catch (e) {
      setError(e instanceof ApiRequestError && e.code === 'report_limit' ? t('limit') : t('failed'));
    }
  }

  return (
    <Section title={t('title')}>
      <p className="text-ink-soft">{t('intro')}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={create.isPending}
          onClick={() => void make()}
          className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {create.isPending ? t('creating') : t('create')}
        </button>
        {error && (
          <span role="alert" className="text-danger">
            {error}
          </span>
        )}
      </div>
      {reports.data && reports.data.length > 0 && (
        <p className="mt-3 text-sm">
          {t('existing')}{' '}
          {reports.data.map((r) => (
            <Link key={r.id} href={`/reports/${r.id}`} className="mr-2 font-semibold text-brand">
              {t('versionLink', { version: r.version })}
            </Link>
          ))}
        </p>
      )}
    </Section>
  );
}
