'use client';

import type { AreasView } from '@where2open/contracts';
import { FACTOR_KEYS, WISH_KEYS, weightsFromWishes, type WishKey } from '@where2open/scoring';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Translate } from '../../lib/format';
import { radiusOptions } from '../../lib/radius';
import type { BusinessType } from '../../lib/types';
import { incompleteSteps, STEP_IDS, type FormErrors, type StepId, type WizardForm } from '../../lib/wizard';
import { useWaitlist, useWaitlistToggle } from '../../lib/queries';
import { Link } from '../../i18n/navigation';
import CoveragePanel from './CoveragePanel';

export interface StepProps {
  form: WizardForm;
  errors: FormErrors;
  update: (patch: Partial<WizardForm>) => void;
}

const inputClass = (invalid: boolean) =>
  `rounded-lg border bg-surface px-3 py-2 ${invalid ? 'border-danger' : 'border-line'}`;

function FieldError({ id, code }: { id: string; code?: string }) {
  const t = useTranslations('Wizard.errors');
  if (!code) return null;
  return (
    <p id={id} role="alert" className="text-xs text-danger">
      {t(code)}
    </p>
  );
}

export function BusinessStep({ form, errors, update, type }: StepProps & { type: BusinessType | undefined }) {
  const t = useTranslations('Wizard');
  return (
    <div className="grid max-w-lg gap-3">
      <label className="grid gap-1">
        <span className="font-medium text-ink-soft">{t('name')}</span>
        <input
          value={form.name}
          maxLength={150}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? 'err-name' : undefined}
          onChange={(e) => update({ name: e.target.value })}
          className={inputClass(!!errors.name)}
        />
        <FieldError id="err-name" code={errors.name} />
      </label>
      <p className="text-muted">
        {t('typeIs')} <strong>{type?.name ?? '…'}</strong>
      </p>
    </div>
  );
}

function humanize(code: string): string {
  const text = code.replace(/[_-]+/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function CustomersStep({ form, errors, update, type }: StepProps & { type: BusinessType | undefined }) {
  const t = useTranslations('Wizard');
  const segments = useTranslations('Wizard.segments');
  const [custom, setCustom] = useState('');
  const label = (code: string) => (segments.has(code) ? segments(code) : humanize(code));
  const suggested = type?.customerSegments ?? [];
  const toggle = (code: string) =>
    update({
      customers: form.customers.includes(code)
        ? form.customers.filter((c) => c !== code)
        : [...form.customers, code].slice(0, 8),
    });
  const add = () => {
    const value = custom.trim().slice(0, 60);
    if (value && !form.customers.includes(value)) update({ customers: [...form.customers, value].slice(0, 8) });
    setCustom('');
  };
  const extras = form.customers.filter((c) => !suggested.includes(c));

  return (
    <fieldset className="grid max-w-lg gap-3">
      <legend className="font-medium text-ink-soft">{t('customers.legend')}</legend>
      <div className="flex flex-wrap gap-2">
        {suggested.map((code) => (
          <label
            key={code}
            className={`cursor-pointer rounded-full border px-3 py-1 ${form.customers.includes(code) ? 'border-brand bg-brand-soft font-semibold' : 'border-line bg-surface'}`}
          >
            <input
              type="checkbox"
              className="sr-only"
              checked={form.customers.includes(code)}
              onChange={() => toggle(code)}
            />
            {label(code)}
          </label>
        ))}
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
      <div className="flex gap-2">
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
        <button
          type="button"
          onClick={add}
          className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:bg-brand-soft"
        >
          {t('customers.add')}
        </button>
      </div>
      <FieldError id="err-customers" code={errors.customers} />
    </fieldset>
  );
}

export function BudgetStep({ form, errors, update }: StepProps) {
  const t = useTranslations('Wizard');
  return (
    <div className="grid max-w-lg gap-3">
      <p className="text-muted">{t('budget.intro')}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('budget.min')}</span>
          <input
            inputMode="decimal"
            value={form.minText}
            aria-invalid={errors.min ? true : undefined}
            onChange={(e) => update({ minText: e.target.value })}
            className={inputClass(!!errors.min)}
          />
          <FieldError id="err-min" code={errors.min} />
        </label>
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('budget.max')}</span>
          <input
            inputMode="decimal"
            value={form.maxText}
            aria-invalid={errors.max ? true : undefined}
            onChange={(e) => update({ maxText: e.target.value })}
            className={inputClass(!!errors.max)}
          />
          <FieldError id="err-max" code={errors.max} />
        </label>
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('budget.currency')}</span>
          <select
            value={form.currency}
            onChange={(e) => update({ currency: e.target.value as 'USD' | 'KHR' })}
            className={inputClass(false)}
          >
            <option value="USD">USD</option>
            <option value="KHR">KHR</option>
          </select>
        </label>
      </div>
      <p className="text-xs text-muted">{t('budget.hint')}</p>
    </div>
  );
}

export function AreaStep({
  form,
  update,
  areas,
  businessTypeId,
}: StepProps & { areas: AreasView | undefined; businessTypeId: string }) {
  const t = useTranslations('Wizard');
  const waitlist = useWaitlist();
  const toggle = useWaitlistToggle();
  const joined = waitlist.data ?? [];
  return (
    <div className="grid max-w-2xl gap-4">
      <div className="grid max-w-lg gap-3">
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('area.city')}</span>
          <select value="phnom-penh" onChange={() => undefined} className={inputClass(false)}>
            <option value="phnom-penh">{areas?.city.name ?? 'Phnom Penh'}</option>
          </select>
        </label>
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('area.district')}</span>
          <select
            value={form.districtId}
            onChange={(e) => update({ districtId: e.target.value })}
            className={inputClass(false)}
          >
            <option value="">{t('area.whole')}</option>
            {areas?.districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <CoveragePanel districtId={form.districtId || undefined} businessTypeId={businessTypeId} />

      {areas && areas.comingSoon.length > 0 && (
        <section aria-labelledby="coming-title" className="rounded-lg border border-dashed border-line bg-surface p-3">
          <h2 id="coming-title" className="font-semibold">
            {t('area.comingTitle')}
          </h2>
          <p className="text-muted">{t('area.comingBody')}</p>
          <ul className="mt-2 grid gap-2">
            {areas.comingSoon.map((c) => {
              const on = joined.includes(c.code);
              return (
                <li key={c.code} className="flex flex-wrap items-center justify-between gap-2">
                  <span>{c.name}</span>
                  <button
                    type="button"
                    aria-pressed={on}
                    disabled={toggle.isPending}
                    onClick={() => toggle.mutate({ cityCode: c.code, joined: on })}
                    className={`rounded-md border px-3 py-1 font-semibold ${on ? 'border-teal bg-teal-soft text-teal' : 'border-line hover:bg-brand-soft'}`}
                  >
                    {on ? t('area.onWaitlist') : t('area.notify')}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

export function PreferencesStep({ form, update, type }: StepProps & { type?: BusinessType }) {
  const t = useTranslations() as Translate;
  const ticked = new Set<string>(form.wishes);
  const used = type ? weightsFromWishes(type.weights, form.wishes) : null;
  const toggleWish = (key: WishKey) =>
    update({ wishes: WISH_KEYS.filter((k) => (k === key ? !ticked.has(k) : ticked.has(k))) });
  return (
    <div className="grid max-w-lg gap-3">
      <p className="text-muted">{t('Wizard.prefs.intro')}</p>
      <fieldset className="grid gap-2 rounded-lg border border-line p-3">
        <legend className="px-1 font-medium text-ink-soft">{t('Wizard.prefs.wishesTitle')}</legend>
        <p className="text-xs text-muted">{t('Wizard.prefs.wishesHelp')}</p>
        {WISH_KEYS.map((key) => (
          <label key={key} className="flex cursor-pointer items-start gap-2">
            <input
              type="checkbox"
              checked={ticked.has(key)}
              onChange={() => toggleWish(key)}
              className="mt-1 h-4 w-4 accent-brand"
            />
            <span>{t(`Wizard.prefs.wishes.${key}`)}</span>
          </label>
        ))}
        {used && (
          <p role="status" className="rounded-md bg-canvas p-2 text-xs text-ink-soft">
            {form.wishes.length === 0 ? t('Wizard.prefs.weightsUsual') : t('Wizard.prefs.weightsRaised')}{' '}
            {FACTOR_KEYS.map((k) => `${t(`Factors.${k}`)} ${used[k]}`).join(' · ')}
          </p>
        )}
      </fieldset>
      <label className="grid gap-1">
        <span className="font-medium text-ink-soft">{t('Wizard.prefs.radius')}</span>
        <select
          value={form.radiusM}
          onChange={(e) => update({ radiusM: Number(e.target.value) })}
          className={inputClass(false)}
        >
          {radiusOptions(t).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        <span className="font-medium text-ink-soft">{t('Wizard.prefs.note')}</span>
        <textarea
          rows={3}
          maxLength={500}
          value={form.note}
          placeholder={t('Wizard.prefs.notePlaceholder')}
          onChange={(e) => update({ note: e.target.value })}
          className={inputClass(false)}
        />
      </label>
    </div>
  );
}

export function ReviewStep({
  form,
  areas,
  type,
  onGo,
  onSaveClose,
  onGenerate,
  generating,
  generateError,
}: {
  form: WizardForm;
  areas: AreasView | undefined;
  type: BusinessType | undefined;
  onGo: (step: number) => void;
  onSaveClose: () => void;
  onGenerate: () => void;
  generating: boolean;
  generateError: 'quota' | 'failed' | null;
}) {
  const t = useTranslations('Wizard');
  const segments = useTranslations('Wizard.segments');
  const missing = incompleteSteps(form);
  const district = areas?.districts.find((d) => d.id === form.districtId)?.name ?? t('area.whole');
  const money = [form.minText, form.maxText].filter(Boolean).join(' – ');
  const customers = form.customers.map((c) => (segments.has(c) ? segments(c) : humanize(c))).join(', ');
  const rows: [string, string][] = [
    [t('name'), form.name],
    [t('type'), type?.name ?? ''],
    [t('steps.customers'), customers || t('review.notSet')],
    [t('steps.budget'), money ? `${money} ${form.currency}` : t('review.notSet')],
    [t('area.district'), `${district}, ${t('area.cityName')}`],
    [t('prefs.radius'), `${form.radiusM} m`],
    [t('prefs.wishesTitle'), form.wishes.length ? form.wishes.map((k) => t(`prefs.wishes.${k}`)).join(', ') : t('review.notSet')],
    [t('prefs.note'), form.note || t('review.notSet')],
  ];

  return (
    <div className="grid max-w-2xl gap-4">
      <dl className="grid gap-2 rounded-xl border border-line bg-surface p-4 sm:grid-cols-[auto_1fr]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="font-medium text-ink-soft">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {missing.length > 0 && (
        <div role="alert" className="rounded-lg border border-amber/40 bg-amber-soft p-3">
          <p className="font-semibold">{t('review.missing')}</p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {missing.map((id: StepId) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => onGo(STEP_IDS.indexOf(id) + 1)}
                  className="rounded-md border border-line bg-surface px-3 py-1 font-semibold"
                >
                  {t(`steps.${id}`)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {generateError === 'quota' && (
        <div role="alert" className="rounded-lg border border-amber/40 bg-amber-soft p-3">
          <p className="font-semibold">{t('review.quotaTitle')}</p>
          <p>{t('review.quotaBody')}</p>
          <Link href="/subscription" className="mt-1 inline-block font-semibold text-brand">
            {t('review.upgrade')}
          </Link>
        </div>
      )}
      {generateError === 'failed' && (
        <p role="alert" className="text-danger">
          {t('review.generateFailed')}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onSaveClose}
          className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:bg-brand-soft"
        >
          {t('review.saveDraft')}
        </button>
        <button
          type="button"
          disabled={missing.length > 0 || generating}
          aria-describedby="generate-note"
          onClick={onGenerate}
          className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
        >
          {generating ? t('review.generating') : t('review.generate')}
        </button>
        <span id="generate-note" className="text-muted">
          {t('review.generateNote')}
        </span>
      </div>
    </div>
  );
}
