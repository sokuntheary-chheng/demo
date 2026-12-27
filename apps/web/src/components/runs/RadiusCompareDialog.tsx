'use client';

import * as Dialog from '@radix-ui/react-dialog';
import type { RunView } from '@where2open/contracts';
import { isSupportedRadius, radiusLabel } from '@where2open/scoring';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useRouter } from '../../i18n/navigation';
import { ApiRequestError, runsApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { useDuplicateRun, useGenerateRun } from '../../lib/queries';
import { radiusOptions } from '../../lib/radius';

interface Props {
  run: RunView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Starts a copy of this analysis at another radius, which uses one analysis from the plan, and opens the side-by-side view. */
export default function RadiusCompareDialog({ run, open, onOpenChange }: Props) {
  const t = useTranslations('RadiusCompare');
  const all = useTranslations() as Translate;
  const router = useRouter();
  const duplicate = useDuplicateRun();
  const generate = useGenerateRun();
  const current = run.summary.radiusM ?? null;
  const options = radiusOptions(all).filter((o) => o.value !== current);
  const preferred = options.find((o) => o.value === (current === 1000 ? 500 : 1000)) ?? options[0];
  const [radius, setRadius] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const chosen = radius ?? preferred?.value ?? 1000;

  async function start() {
    if (!isSupportedRadius(chosen)) return;
    setError(null);
    setBusy(true);
    try {
      const copy = await duplicate.mutateAsync(run.id);
      const prepared = await runsApi.update(copy.id, {
        name: `${run.name} (${radiusLabel(chosen)})`.slice(0, 150),
        inputs: { ...copy.inputs, preferences: { ...copy.inputs.preferences, radiusM: chosen } },
      });
      const started = await generate.mutateAsync(prepared.id);
      onOpenChange(false);
      router.push(`/analyses/compare?a=${run.id}&b=${started.id}`);
    } catch (e) {
      setError(e instanceof ApiRequestError && e.code === 'quota_exceeded' ? t('quota') : e instanceof ApiRequestError && e.code === 'saved_limit' ? t('savedLimit') : t('failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[2000] bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[2001] w-[min(92vw,440px)] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-surface p-5 shadow-xl">
          <Dialog.Title className="text-lg font-bold">{t('title')}</Dialog.Title>
          <Dialog.Description className="mt-1 text-muted">
            {t('body', { radius: current ? radiusLabel(current) : '–' })}
          </Dialog.Description>
          <label className="mt-4 grid gap-1">
            <span className="font-medium text-ink-soft">{t('radiusLabel')}</span>
            <select
              value={chosen}
              onChange={(e) => setRadius(Number(e.target.value))}
              className="rounded-lg border border-line bg-surface px-3 py-2"
            >
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <p className="mt-2 rounded-lg bg-brand-soft p-2 text-sm text-ink-soft">{t('cost')}</p>
          {error && (
            <p role="alert" className="mt-2 text-danger">
              {error}
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <Dialog.Close className="rounded-lg border border-line px-4 py-2 font-semibold hover:bg-brand-soft">
              {t('cancel')}
            </Dialog.Close>
            <button
              type="button"
              disabled={busy}
              onClick={() => void start()}
              className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
            >
              {busy ? t('starting') : t('start')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
