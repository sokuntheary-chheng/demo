'use client';

import type { AreasView } from '@where2open/contracts';
import { FACTOR_KEYS, WISH_KEYS, weightsFromWishes, type WishKey } from '@where2open/scoring';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { Link } from '../../i18n/navigation';
import type { Translate } from '../../lib/format';
import { radiusOptions } from '../../lib/radius';
import { groupTypes } from '../../lib/type-groups';
import type { BusinessType } from '../../lib/types';
import { incompleteSteps, MAX_CUSTOMERS, STEP_IDS, type StepId, type WizardForm } from '../../lib/wizard';
import { Badge } from '../ui';
import { FieldError, humanize, inputClass, type StepProps } from './fields';

const SEGMENTS = ['students', 'office_workers', 'families', 'residents', 'tourists', 'young_professionals', 'shoppers'];

const card = (on: boolean) =>
  `flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${on ? 'border-brand bg-brand-soft' : 'border-line bg-surface hover:border-brand'}`;

export function BusinessStep({ form, errors, update, types }: StepProps & { types: BusinessType[] }) {
  const t = useTranslations('Wizard');
  const groups = useTranslations('Wizard.groups');
  const current = types.find((b) => b.id === form.businessTypeId);
  return (
    <div className="grid gap-5">
      <label className="grid max-w-lg gap-1">
        <span className="font-medium text-ink-soft">{t('name')}</span>
        <input
          value={form.name}
          maxLength={150}
          placeholder={t('namePlaceholder')}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? 'err-name' : undefined}
          onChange={(e) => update({ name: e.target.value })}
          className={inputClass(!!errors.name)}
        />
        <FieldError id="err-name" code={errors.name} />
      </label>

      <fieldset className="grid gap-4">
        <legend className="font-medium text-ink-soft">{t('type')}</legend>
        {groupTypes(types).map(({ group, items }) => (
          <div key={group} className="grid gap-2">
            <p className="text-xs font-bold uppercase tracking-wide text-muted">{groups.has(group) ? groups(group) : humanize(group)}</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((type) => (
                <label key={type.id} className={card(type.id === form.businessTypeId)}>
                  <input
                    type="radio"
                    name="business-type"
                    checked={type.id === form.businessTypeId}
                    onChange={() => update({ businessTypeId: type.id })}
                    className="mt-1 h-4 w-4 accent-brand"
                  />
                  <span className="font-medium">
                    {type.isTuned ? type.name : t('previewSuffix', { name: type.name })}
                  </span>
                </label>
              ))}
            </div>
          </div>
        ))}
        {current && !current.isTuned && <p className="text-sm text-muted">{t('previewNote')}</p>}
      </fieldset>
    </div>
  );
}

export function CustomersStep({ form, errors, update, type }: StepProps & { type: BusinessType | undefined }) {
  const t = useTranslations('Wizard');
  const segments = useTranslations('Wizard.segments');
  const hints = useTranslations('Wizard.segmentHints');
  const [custom, setCustom] = useState('');
  const label = (code: string) => (segments.has(code) ? segments(code) : humanize(code));
  const suggested = [...new Set([...(type?.customerSegments ?? []), ...SEGMENTS])];
  const full = form.customers.length >= MAX_CUSTOMERS;
  const set = (customers: string[]) => update({ customers, primary: customers.includes(form.primary) ? form.primary : '' });
  const toggle = (code: string) =>
    set(form.customers.includes(code) ? form.customers.filter((c) => c !== code) : [...form.customers, code].slice(0, MAX_CUSTOMERS));
  const add = () => {
    const value = custom.trim().slice(0, 60);
    if (value && !form.customers.includes(value) && !full) set([...form.customers, value]);
    setCustom('');
  };
  const extras = form.customers.filter((c) => !suggested.includes(c));

  return (
    <div className="grid gap-5">
      <fieldset className="grid gap-3">
        <legend className="font-medium text-ink-soft">{t('customers.legend')}</legend>
        <p role="status" className="text-sm text-muted">
          {t('customers.count', { count: form.customers.length, max: MAX_CUSTOMERS })}
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {suggested.map((code) => {
            const on = form.customers.includes(code);
            return (
              <label key={code} className={card(on)}>
                <input type="checkbox" checked={on} disabled={!on && full} onChange={() => toggle(code)} className="mt-1 h-4 w-4 accent-brand" />
                <span>
                  <span className="block font-semibold">{label(code)}</span>
                  {hints.has(code) && <span className="block text-sm text-muted">{hints(code)}</span>}
                </span>
              </label>
            );
          })}
        </div>
        {extras.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {extras.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => toggle(value)}
                aria-label={t('customers.remove', { name: value })}
                className="rounded-full border border-brand bg-brand-soft px-3 py-1 font-semibold"
              >
                {value} ✕
              </button>
            ))}
          </div>
        )}
        <div className="flex max-w-lg gap-2">
          <input
            value={custom}
            maxLength={60}
            placeholder={t('customers.placeholder')}
            aria-label={t('customers.customLabel')}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
            className={`${inputClass(false)} flex-1`}
          />
          <button type="button" onClick={add} disabled={full} className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:bg-brand-soft disabled:opacity-50">
            {t('customers.add')}
          </button>
        </div>
        <FieldError id="err-customers" code={errors.customers} />
      </fieldset>

      {form.customers.length > 0 && (
        <label className="grid max-w-lg gap-1">
          <span className="font-medium text-ink-soft">{t('customers.primary')}</span>
          <select value={form.primary} onChange={(e) => update({ primary: e.target.value })} className={inputClass(false)}>
            <option value="">{t('customers.noPrimary')}</option>
            {form.customers.map((c) => (
              <option key={c} value={c}>
                {label(c)}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="rounded-lg bg-canvas p-3 text-sm text-ink-soft">{t('customers.scoringNote')}</p>
    </div>
  );
}

export function BudgetStep({ form, errors, update }: StepProps) {
  const t = useTranslations('Wizard');
  const field = (key: 'min' | 'max', value: string, onChange: (v: string) => void) => (
    <label className="grid gap-1">
      <span className="font-medium text-ink-soft">{t(`budget.${key}`)}</span>
      <input
        inputMode="decimal"
        value={value}
        placeholder={form.currency === 'USD' ? (key === 'min' ? '5,000' : '20,000') : key === 'min' ? '20,000,000' : '80,000,000'}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `err-${key}` : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass(!!errors[key])}
      />
      <FieldError id={`err-${key}`} code={errors[key]} />
    </label>
  );
  return (
    <div className="grid max-w-2xl gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {field('min', form.minText, (minText) => update({ minText }))}
        {field('max', form.maxText, (maxText) => update({ maxText }))}
        <label className="grid content-start gap-1">
          <span className="font-medium text-ink-soft">{t('budget.currency')}</span>
          <select value={form.currency} onChange={(e) => update({ currency: e.target.value as 'USD' | 'KHR' })} className={inputClass(false)}>
            <option value="USD">USD</option>
            <option value="KHR">KHR</option>
          </select>
        </label>
      </div>
      <p className="rounded-lg bg-canvas p-3 text-sm text-ink-soft">{t('budget.hint')}</p>
    </div>
  );
}

export function PreferencesStep({ form, update, type }: StepProps & { type?: BusinessType }) {
  const t = useTranslations() as Translate;
  const ticked = new Set<string>(form.wishes);
  const used = type ? weightsFromWishes(type.weights, form.wishes) : null;
  const toggleWish = (key: WishKey) => update({ wishes: WISH_KEYS.filter((k) => (k === key ? !ticked.has(k) : ticked.has(k))) });
  return (
    <div className="grid gap-5">
      <fieldset className="grid gap-2">
        <legend className="font-medium text-ink-soft">{t('Wizard.prefs.wishesTitle')}</legend>
        <p className="text-sm text-muted">{t('Wizard.prefs.wishesHelp')}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {WISH_KEYS.map((key) => (
            <label key={key} className={card(ticked.has(key))}>
              <input type="checkbox" checked={ticked.has(key)} onChange={() => toggleWish(key)} className="mt-1 h-4 w-4 accent-brand" />
              <span>{t(`Wizard.prefs.wishes.${key}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {used && type && (
        <table className="w-full text-left text-sm">
          <caption className="mb-1 text-left font-medium text-ink-soft">{t('Wizard.prefs.weightsTitle')}</caption>
          <thead>
            <tr className="text-xs uppercase text-muted">
              <th scope="col" className="py-1 pr-3">{t('Breakdown.colFactor')}</th>
              <th scope="col" className="py-1 pr-3 text-right">{t('Wizard.prefs.weightsUsual')}</th>
              <th scope="col" className="py-1 text-right">{t('Wizard.prefs.weightsYours')}</th>
            </tr>
          </thead>
          <tbody>
            {FACTOR_KEYS.map((k) => (
              <tr key={k} className="border-t border-line">
                <th scope="row" className="py-2 pr-3 font-medium">
                  {t(`Factors.${k}`)}
                  <span className="block text-xs font-normal text-muted">{t(`Wizard.prefs.factorHint.${k}`)}</span>
                </th>
                <td className="py-2 pr-3 text-right tabular-nums">{type.weights[k]}%</td>
                <td className={`py-2 text-right tabular-nums ${used[k] === type.weights[k] ? '' : 'font-bold text-brand'}`}>{used[k]}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <label className="grid max-w-lg gap-1">
        <span className="font-medium text-ink-soft">{t('Wizard.prefs.radius')}</span>
        <select value={form.radiusM} onChange={(e) => update({ radiusM: Number(e.target.value) })} className={inputClass(false)}>
          {radiusOptions(t).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span className="text-xs text-muted">{t('Wizard.prefs.radiusHelp')}</span>
      </label>
      <label className="grid max-w-lg gap-1">
        <span className="font-medium text-ink-soft">{t('Wizard.prefs.note')}</span>
        <textarea
          rows={3}
          maxLength={500}
          value={form.note}
          placeholder={t('Wizard.prefs.notePlaceholder')}
          onChange={(e) => update({ note: e.target.value })}
          className={inputClass(false)}
        />
        <span className="text-xs text-muted">{t('Wizard.prefs.noteHelp')}</span>
      </label>
    </div>
  );
}

type Need = 'required' | 'optional' | 'default';

export function ReviewStep({
  form,
  areas,
  type,
  onGo,
  generateError,
}: {
  form: WizardForm;
  areas: AreasView | undefined;
  type: BusinessType | undefined;
  onGo: (step: number) => void;
  generateError: 'quota' | 'saved' | 'failed' | null;
}) {
  const t = useTranslations('Wizard');
  const segments = useTranslations('Wizard.segments');
  const missing = incompleteSteps(form);
  const label = (c: string) => (segments.has(c) ? segments(c) : humanize(c));
  const none = <span className="text-muted">{t('review.notSet')}</span>;
  const money = [form.minText, form.maxText].filter(Boolean).join(' – ');
  const khans = form.areaMode === 'khans' ? (areas?.districts.filter((d) => form.districtIds.includes(d.id)) ?? []) : [];
  const sangkats = khans.length ? (areas?.sangkats.filter((s) => form.sangkats.includes(s.pcode)) ?? []) : [];
  const place = form.areaMode === 'city' ? t('area.whole') : khans.map((d) => d.name).join(', ');

  const sections: Array<{ id: StepId; title: string; need: Need; rows: Array<[string, ReactNode]> }> = [
    { id: 'business', title: t('steps.business'), need: 'required', rows: [[t('name'), form.name || none], [t('type'), type?.name ?? '']] },
    {
      id: 'customers',
      title: t('steps.customers'),
      need: 'required',
      rows: [
        [t('review.groups'), form.customers.map(label).join(', ') || none],
        [t('customers.primary'), form.primary ? label(form.primary) : none],
      ],
    },
    { id: 'budget', title: t('steps.budget'), need: 'optional', rows: [[t('review.range'), money ? `${money} ${form.currency}` : none]] },
    {
      id: 'area',
      title: t('steps.area'),
      need: 'default',
      rows: [
        [t('area.district'), place ? `${place}, ${t('area.cityName')}` : none],
        ...(sangkats.length ? [[t('review.sangkats'), sangkats.map((s) => s.name).join(', ')] as [string, ReactNode]] : []),
      ],
    },
    {
      id: 'preferences',
      title: t('steps.preferences'),
      need: 'default',
      rows: [
        [t('prefs.wishesTitle'), form.wishes.length ? form.wishes.map((k) => t(`prefs.wishes.${k}`)).join(', ') : t('review.usualWeights')],
        [t('prefs.radius'), `${form.radiusM} m`],
        [t('prefs.note'), form.note || none],
      ],
    },
  ];

  return (
    <div className="grid gap-4">
      {missing.length > 0 && (
        <div role="alert" className="rounded-lg border border-amber/40 bg-amber-soft p-3">
          <p className="font-semibold">{t('review.missing')}</p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {missing.map((id) => (
              <li key={id}>
                <button type="button" onClick={() => onGo(STEP_IDS.indexOf(id) + 1)} className="rounded-md border border-line bg-surface px-3 py-1 font-semibold">
                  {t(`steps.${id}`)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {sections.map((s) => (
          <section key={s.id} aria-label={s.title} className={`rounded-xl border p-4 ${missing.includes(s.id) ? 'border-amber' : 'border-line'}`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-semibold">
                {s.title} <Badge>{t(`review.need.${s.need}`)}</Badge>
              </h2>
              <button type="button" aria-label={t('review.editStep', { step: s.title })} onClick={() => onGo(STEP_IDS.indexOf(s.id) + 1)} className="text-sm font-semibold text-brand">
                {t('review.edit')}
              </button>
            </div>
            <dl className="mt-2 grid gap-1 text-sm">
              {s.rows.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      {generateError === 'quota' && (
        <div role="alert" className="rounded-lg border border-amber/40 bg-amber-soft p-3">
          <p className="font-semibold">{t('review.quotaTitle')}</p>
          <p>{t('review.quotaBody')}</p>
          <Link href="/subscription" className="mt-1 inline-block font-semibold text-brand">
            {t('review.upgrade')}
          </Link>
        </div>
      )}
      {generateError === 'saved' && (
        <div role="alert" className="rounded-lg border border-amber/40 bg-amber-soft p-3">
          <p className="font-semibold">{t('review.savedTitle')}</p>
          <p>{t('review.savedBody')}</p>
        </div>
      )}
      {generateError === 'failed' && (
        <p role="alert" className="text-danger">
          {t('review.generateFailed')}
        </p>
      )}
      <p id="generate-note" className="text-sm text-muted">
        {t('review.generateNote')}
      </p>
    </div>
  );
}
