'use client';

import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { WIZARD_STEPS, type RunView } from '@where2open/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link, useRouter } from '../../i18n/navigation';
import { ApiRequestError } from '../../lib/api';
import { useArchiveRun, useAreas, useDeleteRun, useRerunRun, useRestoreRun } from '../../lib/queries';
import Icon from '../shell/Icon';
import { Badge } from '../ui';
import DeleteDraftDialog from '../wizard/DeleteDraftDialog';

const STATUS_TONE = {
  draft: 'amber',
  queued: 'amber',
  running: 'amber',
  done: 'teal',
  failed: 'danger',
  cancelled: 'neutral',
  archived: 'neutral',
} as const;

const MENU_ITEM =
  'cursor-pointer rounded-md px-3 py-1.5 outline-none data-[highlighted]:bg-brand-soft data-[disabled]:opacity-60';

function Thumbnail() {
  return (
    <div
      aria-hidden
      className="relative grid h-[76px] w-[76px] shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-canvas text-muted"
    >
      <svg viewBox="0 0 76 76" className="absolute inset-0 h-full w-full text-line" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M-4 20L80 34M-4 52L80 62M24 -4L34 80M54 -4L48 80" />
      </svg>
      <span className="relative text-brand">
        <Icon name="pin" size={26} />
      </span>
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-0.5 text-xs text-ink-soft">
      {children}
    </span>
  );
}

function MiniBar({ percent }: { percent: number }) {
  return (
    <span aria-hidden className="h-1.5 w-12 overflow-hidden rounded-full bg-line">
      <span className="block h-full rounded-full bg-brand" style={{ width: `${percent}%` }} />
    </span>
  );
}

export default function RunRow({ run }: { run: RunView }) {
  const t = useTranslations('Dashboard');
  const locale = useLocale();
  const router = useRouter();
  const areas = useAreas();
  const remove = useDeleteRun();
  const archive = useArchiveRun();
  const restore = useRestoreRun();
  const rerun = useRerunRun();
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const active = run.status === 'queued' || run.status === 'running';
  const draft = run.status === 'draft';
  const finished = ['done', 'failed', 'cancelled'].includes(run.status);

  async function runAgain() {
    setMessage(null);
    try {
      const next = await rerun.mutateAsync(run.id);
      router.push(`/analyses/${next.id}`);
    } catch (e) {
      setMessage(e instanceof ApiRequestError && e.code === 'quota_exceeded' ? t('quotaUsed') : t('actionFailed'));
    }
  }

  const district = areas.data?.districts.find((d) => d.id === run.inputs.area?.districtId)?.name;
  const place = [district, areas.data?.city.name].filter(Boolean).join(', ');
  const factors = run.status === 'done' && run.summary.weights ? Object.keys(run.summary.weights).length : 0;
  const updated = new Date(run.updatedAt).toLocaleDateString(locale, { dateStyle: 'medium' });
  const meta = [
    run.businessTypeName,
    place,
    t('updated', { date: updated }),
    factors > 0 ? t('factorsEvaluated', { count: factors }) : null,
  ].filter(Boolean);

  return (
    <li className="rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-4">
        <Thumbnail />
        <div className="min-w-0 flex-1 basis-60">
          <p className="truncate text-base font-semibold">
            {run.name}
            {run.kind === 'evaluate' && (
              <span className="ml-2 align-middle">
                <Badge tone="brand">{t('kindEvaluate')}</Badge>
              </span>
            )}
          </p>
          <p className="mt-0.5 text-sm text-muted">{meta.join(' · ')}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[run.status]}>
              <span className="inline-flex items-center gap-1">
                {run.status === 'done' && <Icon name="check" size={12} strokeWidth={2.5} />}
                {t(`status.${run.status}`)}
              </span>
            </Badge>
            {draft && (
              <Chip>
                {t('draftStep', { step: run.step, total: WIZARD_STEPS })}
                <MiniBar percent={(run.step / WIZARD_STEPS) * 100} />
              </Chip>
            )}
            {run.status === 'running' && (
              <Chip>
                {t('runningShort', { percent: run.progress })}
                <MiniBar percent={run.progress} />
              </Chip>
            )}
            {run.status === 'done' && run.bestScore !== null && (
              <Chip>
                {t(run.kind === 'evaluate' ? 'yourScoreLabel' : 'topScoreLabel')}
                <strong className="text-sm text-teal">{t('scoreOutOf', { score: Math.round(run.bestScore) })}</strong>
              </Chip>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={draft ? `/analyses/${run.id}/edit` : `/analyses/${run.id}`}
            className={`rounded-lg px-4 py-2 font-semibold ${draft ? 'border border-line bg-surface hover:bg-brand-soft' : 'bg-brand text-white hover:bg-brand-dark'}`}
          >
            {draft ? t('continue') : t('open')}
          </Link>
          {!active && (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger
                aria-label={t('moreActions', { name: run.name })}
                className="grid h-10 w-10 place-items-center rounded-lg border border-line bg-surface text-ink-soft hover:bg-brand-soft"
              >
                <Icon name="dots" size={18} strokeWidth={3} />
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={6}
                  className="z-[2000] min-w-44 rounded-lg border border-line bg-surface p-1 shadow-lg"
                >
                  {finished && (
                    <DropdownMenu.Item disabled={rerun.isPending} onSelect={() => void runAgain()} className={MENU_ITEM}>
                      {t('rerun')}
                    </DropdownMenu.Item>
                  )}
                  {finished && (
                    <DropdownMenu.Item
                      disabled={archive.isPending}
                      onSelect={() => archive.mutate(run.id)}
                      className={MENU_ITEM}
                    >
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
                  {!active && (
                    <>
                      <DropdownMenu.Separator className="my-1 h-px bg-line" />
                      <DropdownMenu.Item
                        onSelect={() => setConfirmDelete(true)}
                        className={`${MENU_ITEM} font-semibold text-danger data-[highlighted]:bg-danger-soft`}
                      >
                        {t('delete')}
                      </DropdownMenu.Item>
                    </>
                  )}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          )}
        </div>
      </div>
      {!active && (
        <DeleteDraftDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          busy={remove.isPending}
          onConfirm={() => remove.mutate(run.id)}
        />
      )}
      {message && (
        <p role="alert" className="mt-2 text-danger">
          {message}{' '}
          {message === t('quotaUsed') && (
            <Link href="/subscription" className="font-semibold text-brand">
              {t('managePlan')}
            </Link>
          )}
        </p>
      )}
    </li>
  );
}
