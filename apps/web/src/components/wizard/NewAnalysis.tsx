'use client';

import type { WishKey } from '@where2open/scoring';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link, useRouter } from '../../i18n/navigation';
import { ApiRequestError, runsApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { useBusinesses, useBusinessTypes, useCreateRun } from '../../lib/queries';
import { groupTypes } from '../../lib/type-groups';
import { ErrorBox, Spinner } from '../ui';

const cardClass = 'flex h-full w-full flex-col gap-2 rounded-xl border p-5 text-left';

const GENERAL_TYPE = 'general';

type Mode = 'start' | 'explore';

function ObjectiveCards({ onStart }: { onStart: (mode: Mode) => void }) {
  const t = useTranslations('Wizard.objective');
  return (
    <ul className="grid gap-4 md:grid-cols-3">
      <li>
        <Link href="/evaluate" className={`${cardClass} border-line bg-surface hover:border-brand hover:bg-brand-soft`}>
          <span className="text-xs font-semibold tracking-wider text-brand">01</span>
          <span className="text-lg font-bold">{t('haveTitle')}</span>
          <span className="text-muted">{t('haveBody')}</span>
        </Link>
      </li>
      <li>
        <button type="button" onClick={() => onStart('start')} className={`${cardClass} border-line bg-surface hover:border-brand hover:bg-brand-soft`}>
          <span className="text-xs font-semibold tracking-wider text-brand">02</span>
          <span className="text-lg font-bold">{t('startTitle')}</span>
          <span className="text-muted">{t('startBody')}</span>
        </button>
      </li>
      <li>
        <button type="button" onClick={() => onStart('explore')} className={`${cardClass} border-line bg-surface hover:border-brand hover:bg-brand-soft`}>
          <span className="flex items-center gap-2 text-xs font-semibold tracking-wider text-brand">
            03
            <span className="rounded-full border border-line px-2 py-0.5 normal-case tracking-normal text-muted">{t('preview')}</span>
          </span>
          <span className="text-lg font-bold">{t('exploreTitle')}</span>
          <span className="text-muted">{t('exploreBody')}</span>
          <span className="text-xs text-muted">{t('exploreNote')}</span>
        </button>
      </li>
    </ul>
  );
}

/** Set when the area explorer sends a person here with ticks: the type and the wishes are carried into the new draft. */
export interface NewAnalysisStart {
  typeId: string;
  wishes: WishKey[];
}

export default function NewAnalysis({ initial }: { initial?: NewAnalysisStart }) {
  const t = useTranslations() as Translate;
  const router = useRouter();
  const types = useBusinessTypes();
  const businesses = useBusinesses();
  const create = useCreateRun();
  const [started, setStarted] = useState(initial !== undefined);
  const [mode, setMode] = useState<Mode>('start');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [typeId, setTypeId] = useState(initial?.typeId ?? '');
  const [businessId, setBusinessId] = useState('');

  const ownTypes = (types.data ?? []).filter((b) => b.id !== GENERAL_TYPE);
  const groups = groupTypes(ownTypes);
  const selectedType = mode === 'explore' ? GENERAL_TYPE : typeId || ownTypes[0]?.id || '';
  const selected = types.data?.find((b) => b.id === selectedType);
  const mine = (businesses.data ?? []).filter((b) => b.businessTypeId === selectedType);
  const groupNames = useTranslations('Wizard.groups');
  const groupLabel = (group: string) => (groupNames.has(group) ? groupNames(group) : group);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const run = await create.mutateAsync({
        businessTypeId: selectedType,
        ...(name.trim() ? { name: name.trim() } : {}),
        ...(description.trim() && !businessId ? { description: description.trim() } : {}),
        ...(businessId ? { businessId } : {}),
      });
      if (initial && initial.wishes.length > 0) {
        await runsApi.update(run.id, { inputs: { preferences: { wishes: initial.wishes } } });
      }
      router.replace(`/analyses/${run.id}/edit?step=2`);
    } catch {
      return;
    }
  }

  if (types.isPending)
    return (
      <div className="p-6">
        <Spinner label={t('Common.loading')} />
      </div>
    );
  const limit = create.error instanceof ApiRequestError && create.error.code === 'draft_limit';

  if (!started) {
    return (
      <div className="mx-auto max-w-5xl space-y-5 p-6">
        <div>
          <h1 className="text-2xl font-bold">{t('Wizard.objective.title')}</h1>
          <p className="text-muted">{t('Wizard.objective.intro')}</p>
        </div>
        <ObjectiveCards
          onStart={(next) => {
            setMode(next);
            setStarted(true);
          }}
        />
        <Link href="/dashboard" className="inline-block rounded-lg border border-line bg-surface px-5 py-2 font-semibold hover:bg-brand-soft">
          {t('Wizard.cancelNew')}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="mx-auto max-w-2xl space-y-5 p-6">
      <div>
        <h1 className="text-2xl font-bold">{t(mode === 'explore' ? 'Wizard.exploreFormTitle' : 'Wizard.newTitle')}</h1>
        <p className="text-muted">{t('Wizard.newIntro')}</p>
      </div>
      <div className="grid gap-4 rounded-xl border border-line bg-surface p-5">
        {mode === 'explore' ? (
          <p role="note" className="rounded-lg bg-brand-soft p-3 text-sm text-ink-soft">
            {t('Wizard.exploreModeNote')}
          </p>
        ) : (
          <div className="grid gap-1">
            <label htmlFor="new-type" className="font-medium text-ink-soft">
              {t('Wizard.type')}
            </label>
            <select
              id="new-type"
              aria-describedby={selected && !selected.isTuned ? 'new-type-note' : undefined}
              value={selectedType}
              onChange={(e) => {
                setTypeId(e.target.value);
                setBusinessId('');
              }}
              className="rounded-lg border border-line bg-surface px-3 py-2"
            >
              {groups.map(({ group, items }) => (
                <optgroup key={group} label={groupLabel(group)}>
                  {items.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.isTuned ? b.name : t('Wizard.previewSuffix', { name: b.name })}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {selected && !selected.isTuned && (
              <p id="new-type-note" role="note" className="rounded-lg bg-brand-soft p-2 text-sm text-ink-soft">
                {t('Wizard.previewNote')}
              </p>
            )}
          </div>
        )}
        <div className="grid gap-1">
          <label htmlFor="new-name" className="font-medium text-ink-soft">
            {t('Wizard.nameOptional')}
          </label>
          <input
            id="new-name"
            aria-describedby="new-name-hint"
            value={name}
            maxLength={150}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-line bg-surface px-3 py-2"
          />
          <span id="new-name-hint" className="text-xs text-muted">
            {t('Wizard.nameHint')}
          </span>
        </div>
        <div className="grid gap-1">
          <label htmlFor="new-description" className="font-medium text-ink-soft">
            {t('Wizard.description')}
          </label>
          <textarea
            id="new-description"
            aria-describedby="new-description-hint"
            value={description}
            maxLength={1000}
            rows={3}
            onChange={(e) => setDescription(e.target.value)}
            className="rounded-lg border border-line bg-surface px-3 py-2"
          />
          <span id="new-description-hint" className="text-xs text-muted">
            {t('Wizard.descriptionHint')}
          </span>
        </div>
        {mode === 'start' && mine.length > 0 && (
          <label className="grid gap-1">
            <span className="font-medium text-ink-soft">{t('Wizard.existing')}</span>
            <select
              value={businessId}
              onChange={(e) => setBusinessId(e.target.value)}
              className="rounded-lg border border-line bg-surface px-3 py-2"
            >
              <option value="">{t('Wizard.existingNone')}</option>
              {mine.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {create.isError && <ErrorBox message={limit ? t('Wizard.draftLimit') : t('Auth.errors.generic')} />}
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={create.isPending || !selectedType}
          className="rounded-lg bg-brand px-5 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {t('Wizard.create')}
        </button>
        <button
          type="button"
          onClick={() => setStarted(false)}
          className="rounded-lg border border-line bg-surface px-5 py-2 font-semibold hover:bg-brand-soft"
        >
          {t('Wizard.back')}
        </button>
        <Link
          href="/dashboard"
          className="rounded-lg border border-line bg-surface px-5 py-2 font-semibold hover:bg-brand-soft"
        >
          {t('Wizard.cancelNew')}
        </Link>
      </div>
    </form>
  );
}
