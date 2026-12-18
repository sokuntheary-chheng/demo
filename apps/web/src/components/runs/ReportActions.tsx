'use client';

import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useRouter } from '../../i18n/navigation';
import { ApiRequestError } from '../../lib/api';
import { useCreateReport, useReportsForRun } from '../../lib/queries';
import { MENU_ITEM } from '../pages/RunActionsMenu';

/** Makes a new version of the report for a finished analysis. */
export default function CreateReportButton({ runId }: { runId: string }) {
  const t = useTranslations('Report.actions');
  const router = useRouter();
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
    <>
      <button
        type="button"
        disabled={create.isPending}
        onClick={() => void make()}
        className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
      >
        {create.isPending ? t('creating') : t('create')}
      </button>
      {error && (
        <p role="alert" className="basis-full text-sm text-danger sm:text-right">
          {error}
        </p>
      )}
    </>
  );
}

/** One menu entry for each report that already exists for this analysis. Render it inside a dropdown menu. */
export function ReportVersionItems({ runId }: { runId: string }) {
  const t = useTranslations('Report.actions');
  const router = useRouter();
  const reports = useReportsForRun(runId);
  if (!reports.data || reports.data.length === 0) return null;
  return (
    <>
      {reports.data.map((r) => (
        <DropdownMenu.Item key={r.id} onSelect={() => router.push(`/reports/${r.id}`)} className={MENU_ITEM}>
          {t('menuVersion', { version: r.version })}
        </DropdownMenu.Item>
      ))}
    </>
  );
}
