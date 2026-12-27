'use client';

import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import type { RunView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { useRouter } from '../../i18n/navigation';
import { ApiRequestError } from '../../lib/api';
import {
  useArchiveRun,
  useCreateReport,
  useDeleteRun,
  useDuplicateRun,
  usePurgeRun,
  useRerunRun,
  useRestoreRun,
} from '../../lib/queries';
import { useRunFavorite } from '../../lib/use-run-favorite';
import { ReportVersionItems } from '../runs/ReportActions';
import Icon from '../shell/Icon';
import DeleteRunDialog from './DeleteRunDialog';

export const MENU_ITEM =
  'cursor-pointer rounded-md px-3 py-1.5 outline-none data-[highlighted]:bg-brand-soft data-[disabled]:opacity-60';

export type RunActionError = 'quota' | 'saved' | 'reportLimit' | 'failed';

interface Props {
  run: RunView;
  /** The dashboard row has no buttons of its own for reports and copies, so the menu offers them. */
  inList?: boolean;
  onError: (error: RunActionError | null) => void;
  onArchived?: () => void;
  onDeleted?: () => void;
  /** Extra menu items for one page, shown above the common ones. */
  extra?: ReactNode;
}

/** The "more actions" menu for one analysis, shared by the dashboard rows and the analysis page. */
export default function RunActionsMenu({ run, inList, onError, onArchived, onDeleted, extra }: Props) {
  const t = useTranslations('Dashboard');
  const router = useRouter();
  const remove = useDeleteRun();
  const purge = usePurgeRun();
  const report = useCreateReport();
  const duplicate = useDuplicateRun();
  const archive = useArchiveRun();
  const restore = useRestoreRun();
  const rerun = useRerunRun();
  const favorite = useRunFavorite(run);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const active = run.status === 'queued' || run.status === 'running';
  const finished = ['done', 'failed', 'cancelled'].includes(run.status);
  if (active) return null;

  async function runAgain() {
    onError(null);
    try {
      const next = await rerun.mutateAsync(run.id);
      router.push(`/analyses/${next.id}`);
    } catch (e) {
      onError(e instanceof ApiRequestError && e.code === 'quota_exceeded' ? 'quota' : e instanceof ApiRequestError && e.code === 'saved_limit' ? 'saved' : 'failed');
    }
  }

  async function makeReport() {
    onError(null);
    try {
      const made = await report.mutateAsync(run.id);
      router.push(`/reports/${made.id}`);
    } catch (e) {
      onError(e instanceof ApiRequestError && e.code === 'report_limit' ? 'reportLimit' : 'failed');
    }
  }

  async function editCopy() {
    onError(null);
    try {
      const copy = await duplicate.mutateAsync(run.id);
      router.push(`/analyses/${copy.id}/edit`);
    } catch {
      onError('failed');
    }
  }

  async function discard(action: typeof remove) {
    onError(null);
    try {
      await action.mutateAsync(run.id);
      setConfirmDelete(false);
      onDeleted?.();
    } catch {
      setConfirmDelete(false);
      onError('failed');
    }
  }

  async function toggleFavorite() {
    onError(null);
    try {
      await favorite.toggle.mutateAsync();
    } catch {
      onError('failed');
    }
  }

  async function archiveRun() {
    onError(null);
    try {
      await archive.mutateAsync(run.id);
      onArchived?.();
    } catch {
      onError('failed');
    }
  }

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger
          aria-label={t('moreActions', { name: run.name })}
          className="grid h-10 w-10 place-items-center rounded-lg border border-line bg-surface text-ink-soft hover:bg-brand-soft"
        >
          <Icon name="dotsVertical" size={18} strokeWidth={3} />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={6}
            className="z-[2000] min-w-48 rounded-lg border border-line bg-surface p-1 shadow-lg"
          >
            {extra && (
              <>
                {extra}
                <DropdownMenu.Separator className="my-1 h-px bg-line" />
              </>
            )}
            {inList && run.status === 'done' && (
              <>
                <DropdownMenu.Item disabled={report.isPending} onSelect={() => void makeReport()} className={MENU_ITEM}>
                  {t('generateReport')}
                </DropdownMenu.Item>
                <ReportVersionItems runId={run.id} />
              </>
            )}
            {run.status === 'done' && (
              <DropdownMenu.Item
                disabled={favorite.toggle.isPending}
                onSelect={() => void toggleFavorite()}
                className={MENU_ITEM}
              >
                {favorite.isFavorite ? t('removeFavorite') : t('addFavorite')}
              </DropdownMenu.Item>
            )}
            {inList && finished && (
              <DropdownMenu.Item disabled={duplicate.isPending} onSelect={() => void editCopy()} className={MENU_ITEM}>
                {t('editCopy')}
              </DropdownMenu.Item>
            )}
            {finished && (
              <DropdownMenu.Item disabled={rerun.isPending} onSelect={() => void runAgain()} className={MENU_ITEM}>
                {t('rerun')}
              </DropdownMenu.Item>
            )}
            {finished && (
              <DropdownMenu.Item disabled={archive.isPending} onSelect={() => void archiveRun()} className={MENU_ITEM}>
                {t('archive')}
              </DropdownMenu.Item>
            )}
            {run.status === 'archived' && (
              <DropdownMenu.Item
                disabled={restore.isPending}
                onSelect={() => restore.mutate(run.id)}
                className={MENU_ITEM}
              >
                {t('restore')}
              </DropdownMenu.Item>
            )}
            <DropdownMenu.Separator className="my-1 h-px bg-line" />
            <DropdownMenu.Item
              onSelect={() => setConfirmDelete(true)}
              className={`${MENU_ITEM} font-semibold text-danger data-[highlighted]:bg-danger-soft`}
            >
              {t('delete')}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <DeleteRunDialog
        name={run.name}
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        busy={remove.isPending || purge.isPending}
        onTrash={() => void discard(remove)}
        onPurge={() => void discard(purge)}
      />
    </>
  );
}
