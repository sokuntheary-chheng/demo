'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiRequestError } from '../lib/api';
import { DATA_CLASSES, KNOWN_LIMITS } from '../lib/limits';
import type { DatasetInfo } from '../lib/types';
import { Badge, ErrorBox, Spinner } from './ui';

interface Props {
  open: boolean;
  onClose: () => void;
}

type State = { status: 'loading' } | { status: 'ready'; items: DatasetInfo[] } | { status: 'error'; message: string };

export default function DataPanel({ open, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<State>({ status: 'loading' });

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      setState({ status: 'ready', items: await api.datasets() });
    } catch (e) {
      setState({ status: 'error', message: e instanceof ApiRequestError ? e.message : 'Could not load the dataset list.' });
    }
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      void load();
    }
    if (!open && dialog.open) dialog.close();
  }, [open, load]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="data-title"
      className="m-auto w-[min(760px,94vw)] max-h-[88vh] overflow-y-auto rounded-2xl border border-line bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/40"
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="data-title" className="text-lg font-extrabold">Data and limitations</h2>
            <p className="text-muted">What every score is built from, where it came from, and what it cannot tell you.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-line px-3 py-1 font-medium hover:bg-canvas">Close</button>
        </div>

        <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-ink-soft">Three kinds of data, kept apart</h3>
        <ul className="mt-2 grid gap-2 sm:grid-cols-3">
          {DATA_CLASSES.map((c) => (
            <li key={c.name} className="rounded-lg border border-line p-3">
              <Badge tone={c.tone}>{c.name}</Badge>
              <p className="mt-1 text-xs text-ink-soft">{c.text}</p>
            </li>
          ))}
        </ul>

        <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-ink-soft">Datasets in use</h3>
        {state.status === 'loading' && <div className="mt-2"><Spinner label="Loading datasets…" /></div>}
        {state.status === 'error' && <div className="mt-2"><ErrorBox message={state.message} onRetry={() => void load()} /></div>}
        {state.status === 'ready' && (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Datasets with source, licence, retrieval date and known limits</caption>
              <thead>
                <tr className="border-b border-line text-muted">
                  <th scope="col" className="py-1 pr-2">Dataset</th>
                  <th scope="col" className="py-1 pr-2">Source and licence</th>
                  <th scope="col" className="py-1 pr-2">Retrieved</th>
                  <th scope="col" className="py-1 pr-2 text-right">Rows</th>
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
                    <td className="py-2 pr-2 whitespace-nowrap">{d.retrievedAt}{d.version ? <span className="block text-muted">v {d.version}</span> : null}</td>
                    <td className="py-2 text-right tabular-nums">{d.rowCount.toLocaleString('en-US')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">
              Mode “bundled” means a snapshot loaded from files, not a live query. Map tiles and place data: © OpenStreetMap contributors, ODbL 1.0 (
              <a className="text-brand underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">copyright</a>). Population: WorldPop,
              CC BY 4.0 (<a className="text-brand underline" href="https://www.worldpop.org" target="_blank" rel="noreferrer">worldpop.org</a>).
            </p>
          </div>
        )}

        <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-ink-soft">What to keep in mind</h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-ink-soft">
          {KNOWN_LIMITS.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted">Model where2open-5f-v1: population, target customers, competition, accessibility and facilities, with weights set per business type.</p>
      </div>
    </dialog>
  );
}
