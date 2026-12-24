'use client';

import type { WishKey } from '@where2open/scoring';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useRouter } from '../../i18n/navigation';
import { ApiRequestError, runsApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { useBusinesses, useBusinessTypes, useCreateRun } from '../../lib/queries';
import { groupTypes } from '../../lib/type-groups';
import { ErrorBox, Spinner } from '../ui';
import Icon from '../shell/Icon';

const GENERAL_TYPE = 'general';

type Mode = 'start' | 'explore';

type CardTone = { shape: string; badge: string; dot: string };

const tones: CardTone[] = [
  { shape: 'text-[#2563eb]', badge: 'bg-[#2563eb]', dot: 'bg-[#2563eb]' },
  { shape: 'text-[#0284c7]', badge: 'bg-[#0284c7]', dot: 'bg-[#0284c7]' },
  { shape: 'text-[#0f9488]', badge: 'bg-[#0f9488]', dot: 'bg-[#0f9488]' },
];

const glyph = {
  width: 26,
  height: 26,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

const glyphs = [
  <Icon key="pin" name="pin" size={26} strokeWidth={1.8} />,
  <svg key="shop" {...glyph}>
    <path d="M3 9l1.5-5h15L21 9M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M5 12v8h14v-8M10 20v-5h4v5" />
  </svg>,
  <svg key="target" {...glyph}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1.2" />
  </svg>,
];

const shapePath = 'M16 56Q0 56 6 42L30 10Q35 2 46 2H194Q205 2 210 10L234 42Q240 56 224 56Z';

function ObjectiveCard({
  index,
  title,
  body,
  note,
  preview,
  children,
}: {
  index: number;
  title: string;
  body: string;
  note?: string;
  preview?: string;
  children: (content: ReactNode, className: string) => ReactNode;
}) {
  const tone = tones[index];
  const content = (
    <>
      <span
        aria-hidden="true"
        className={`absolute left-1/2 top-0 grid h-[4.5rem] w-[4.5rem] -translate-x-1/2 -translate-y-[3.25rem] place-items-center rounded-full bg-surface shadow-lg ring-1 ring-line`}
      >
        <span className={`grid h-14 w-14 place-items-center rounded-full text-xl font-extrabold text-white ${tone.badge}`}>
          {String(index + 1).padStart(2, '0')}
        </span>
      </span>
      <svg
        aria-hidden="true"
        viewBox="0 0 240 58"
        preserveAspectRatio="none"
        className={`absolute -top-5 left-1/2 h-16 w-[calc(100%+1.5rem)] -translate-x-1/2 ${tone.shape}`}
      >
        <path d={shapePath} fill="currentColor" />
      </svg>
      {preview && (
        <span className="relative z-10 mt-3 rounded-full bg-white/90 px-4 py-1 text-sm font-semibold text-[#0b5f58]">{preview}</span>
      )}
      <span className={`relative text-center text-xl font-extrabold leading-snug text-ink ${preview ? 'mt-12' : 'mt-[3.75rem]'}`}>{title}</span>
      <span className="relative mt-3 text-center text-muted">{body}</span>
      {note && <span className="relative mt-3 text-center text-xs text-muted">{note}</span>}
    </>
  );
  return (
    <li className="relative pb-12 pt-14">
      {children(
        content,
        'group relative flex min-h-[19rem] w-full flex-col items-center rounded-2xl bg-surface px-7 pb-24 text-left shadow-[0_12px_30px_rgba(23,37,84,0.12)] ring-1 ring-line transition-transform duration-300 hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0',
      )}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-3 bottom-[5.25rem] grid h-[4.25rem] w-[4.25rem] place-items-center rounded-full bg-surface text-brand shadow-lg ring-1 ring-line"
      >
        <span className={`grid h-12 w-12 place-items-center rounded-full text-white ${tone.badge}`}>{glyphs[index]}</span>
      </span>
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-4 bottom-0 h-12">
        <svg viewBox="0 0 100 20" preserveAspectRatio="none" className="h-full w-full text-line" fill="none">
          <path d="M1 16H68L94 2" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute bottom-[0.4rem] left-0 h-2 w-2 rounded-full bg-muted/50" />
        <span className="absolute right-[5%] top-0 h-2 w-2 -translate-y-0 rounded-full bg-muted/50" />
      </span>
    </li>
  );
}

function ObjectiveCards({ onStart }: { onStart: (mode: Mode) => void }) {
  const t = useTranslations('Wizard.objective');
  return (
    <ul className="grid gap-x-8 gap-y-6 pt-6 md:grid-cols-3">
      <ObjectiveCard index={0} title={t('haveTitle')} body={t('haveBody')}>
        {(content, className) => (
          <Link href="/evaluate" className={className}>
            {content}
          </Link>
        )}
      </ObjectiveCard>
      <ObjectiveCard index={1} title={t('startTitle')} body={t('startBody')}>
        {(content, className) => (
          <button type="button" onClick={() => onStart('start')} className={className}>
            {content}
          </button>
        )}
      </ObjectiveCard>
      <ObjectiveCard index={2} title={t('exploreTitle')} body={t('exploreBody')} note={t('exploreNote')} preview={t('preview')}>
        {(content, className) => (
          <button type="button" onClick={() => onStart('explore')} className={className}>
            {content}
          </button>
        )}
      </ObjectiveCard>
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
