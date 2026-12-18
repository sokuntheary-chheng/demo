'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError } from '../lib/api';
import type { Translate } from '../lib/format';
import { useDisplay } from '../lib/use-display';
import { DATA_CLASSES, KNOWN_LIMIT_KEYS } from '../lib/limits';
import type { DatasetInfo } from '../lib/types';
import { Badge, ErrorBox, Spinner } from './ui';

type State = { status: 'loading' } | { status: 'ready'; items: DatasetInfo[] } | { status: 'error'; message: string };

export default function DataPanel() {
  const t = useTranslations() as Translate;
  const display = useDisplay();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>({ status: 'loading' });

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      setState({ status: 'ready', items: await api.datasets() });
    } catch (e) {
      setState({ status: 'error', message: e instanceof ApiRequestError ? e.message : t('Data.loadFailed') });
    }
  }, [t]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className="whitespace-nowrap rounded-lg border border-line bg-surface px-3 py-1.5 font-semibold text-brand hover:bg-brand-soft">
        {t('Header.dataButton')}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[2000] bg-ink/40" />
        <Dialog.Content
          aria-describedby="data-subtitle"
          className="fixed left-1/2 top-1/2 z-[2001] max-h-[88vh] w-[min(760px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl"
        >
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="text-lg font-extrabold">{t('Data.title')}</Dialog.Title>
                <Dialog.Description id="data-subtitle" className="text-muted">
                  {t('Data.subtitle')}
                </Dialog.Description>
              </div>
              <Dialog.Close className="rounded-lg border border-line px-3 py-1 font-medium hover:bg-canvas">
                {t('Common.close')}
              </Dialog.Close>
            </div>

            <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-ink-soft">{t('Data.threeKinds')}</h3>
            <ul className="mt-2 grid gap-2 sm:grid-cols-3">
              {DATA_CLASSES.map((c) => (
                <li key={c.key} className="rounded-lg border border-line p-3">
                  <Badge tone={c.tone}>{t(`Data.classes.${c.key}.name`)}</Badge>
                  <p className="mt-1 text-xs text-ink-soft">{t(`Data.classes.${c.key}.text`)}</p>
                </li>
              ))}
            </ul>

            <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-ink-soft">{t('Data.datasetsInUse')}</h3>
            {state.status === 'loading' && (
              <div className="mt-2">
                <Spinner label={t('Data.loadingDatasets')} />
              </div>
            )}
            {state.status === 'error' && (
              <div className="mt-2">
                <ErrorBox message={state.message} onRetry={() => void load()} />
              </div>
            )}
            {state.status === 'ready' && (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <caption className="sr-only">{t('Data.tableCaption')}</caption>
                  <thead>
                    <tr className="border-b border-line text-muted">
                      <th scope="col" className="py-1 pr-2">
                        {t('Data.colDataset')}
                      </th>
                      <th scope="col" className="py-1 pr-2">
                        {t('Data.colSource')}
                      </th>
                      <th scope="col" className="py-1 pr-2">
                        {t('Data.colRetrieved')}
                      </th>
                      <th scope="col" className="py-1 pr-2 text-right">
                        {t('Data.colRows')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.items.map((d) => (
                      <tr key={d.dataset} className="border-b border-line align-top last:border-0">
                        <th scope="row" className="py-2 pr-2 font-semibold">
                          {d.dataset}
                          <span className="block font-normal text-muted">{d.mode}</span>
                        </th>
                        <td className="py-2 pr-2">
                          {d.source}, {d.licence}
                          {d.limitations && <span className="mt-0.5 block text-muted">{d.limitations}</span>}
                        </td>
                        <td className="py-2 pr-2 whitespace-nowrap">
                          {d.retrievedAt}
                          {d.version ? (
                            <span className="block text-muted">{t('Data.version', { version: d.version })}</span>
                          ) : null}
                        </td>
                        <td className="py-2 text-right tabular-nums">{display.number(d.rowCount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 text-xs text-muted">
                  {t('Data.bundledNote')} {t('Data.osmCredit')}
                  <a
                    className="text-brand underline"
                    href="https://www.openstreetmap.org/copyright"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t('Data.osmLink')}
                  </a>
                  {t('Data.popCredit')}
                  <a className="text-brand underline" href="https://www.worldpop.org" target="_blank" rel="noreferrer">
                    worldpop.org
                  </a>
                  ).
                </p>
              </div>
            )}

            <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-ink-soft">{t('Data.keepInMind')}</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-ink-soft">
              {KNOWN_LIMIT_KEYS.map((key) => (
                <li key={key}>{t(`Data.limits.${key}`)}</li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-muted">{t('Data.modelNote')}</p>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
