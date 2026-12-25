'use client';

import type { AreasView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useWaitlist, useWaitlistToggle } from '../../lib/queries';
import CoveragePanel from './CoveragePanel';
import KhanMap from './KhanMap';
import { FieldError, type StepProps } from './fields';

const choice = (on: boolean) =>
  `flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${on ? 'border-brand bg-brand-soft' : 'border-line bg-surface hover:border-brand'}`;

export default function AreaStep({ form, errors, update, areas }: StepProps & { areas: AreasView | undefined }) {
  const t = useTranslations('Wizard.area');
  const waitlist = useWaitlist();
  const toggle = useWaitlistToggle();
  const joined = waitlist.data ?? [];
  const [search, setSearch] = useState('');
  const districts = areas?.districts ?? [];
  const sangkats = areas?.sangkats ?? [];
  const chosen = districts.filter((d) => form.districtIds.includes(d.id));
  const selectedCodes = useMemo(
    () => new Set((areas?.districts ?? []).filter((d) => form.areaMode === 'khans' && form.districtIds.includes(d.id)).map((d) => d.code)),
    [areas, form.areaMode, form.districtIds],
  );
  const visible = districts.filter((d) => d.name.toLowerCase().includes(search.trim().toLowerCase()));

  const setKhans = (ids: string[]) => {
    const codes = new Set(districts.filter((d) => ids.includes(d.id)).map((d) => d.code));
    update({
      areaMode: 'khans',
      districtIds: ids,
      sangkats: form.sangkats.filter((p) => codes.has(sangkats.find((s) => s.pcode === p)?.khanCode ?? '')),
    });
  };
  const toggleKhan = (id: string) => {
    const current = form.areaMode === 'khans' ? form.districtIds : [];
    setKhans(current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
  };
  const toggleSangkat = (pcode: string) =>
    update({ sangkats: form.sangkats.includes(pcode) ? form.sangkats.filter((p) => p !== pcode) : [...form.sangkats, pcode] });

  return (
    <div className="grid gap-5">
      <p className="font-medium text-ink-soft">
        {t('city')}: <strong className="text-ink">{areas?.city.name ?? 'Phnom Penh'}</strong>
      </p>

      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">{t('modeLegend')}</legend>
        <label className={choice(form.areaMode === 'city')}>
          <input
            type="radio"
            name="area-mode"
            checked={form.areaMode === 'city'}
            onChange={() => update({ areaMode: 'city', districtIds: [], sangkats: [] })}
            className="mt-1 h-4 w-4 accent-brand"
          />
          <span>
            <span className="block font-semibold">{t('whole')}</span>
            <span className="block text-sm text-muted">{t('wholeBody')}</span>
          </span>
        </label>
        <label className={choice(form.areaMode === 'khans')}>
          <input
            type="radio"
            name="area-mode"
            checked={form.areaMode === 'khans'}
            onChange={() => update({ areaMode: 'khans' })}
            className="mt-1 h-4 w-4 accent-brand"
          />
          <span>
            <span className="block font-semibold">{t('specific')}</span>
            <span className="block text-sm text-muted">{t('specificBody')}</span>
          </span>
        </label>
      </fieldset>

      <div className="grid gap-4 lg:grid-cols-2">
        {form.areaMode === 'khans' && (
          <fieldset className="grid content-start gap-2">
            <legend className="sr-only">{t('khanLegend')}</legend>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p role="status" className="font-semibold">
                {t('selectedCount', { count: form.districtIds.length, total: districts.length })}
              </p>
              <span className="flex gap-3 text-sm font-semibold text-brand">
                <button type="button" onClick={() => setKhans(districts.map((d) => d.id))}>
                  {t('selectAll')}
                </button>
                <button type="button" onClick={() => update({ districtIds: [], sangkats: [] })}>
                  {t('clear')}
                </button>
              </span>
            </div>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('search')}
              aria-label={t('search')}
              className="rounded-lg border border-line bg-surface px-3 py-2"
            />
            <ul className="grid gap-1 sm:grid-cols-2">
              {visible.map((d) => (
                <li key={d.id}>
                  <label
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 ${form.districtIds.includes(d.id) ? 'border-brand bg-brand-soft font-semibold' : 'border-line'}`}
                  >
                    <input type="checkbox" checked={form.districtIds.includes(d.id)} onChange={() => toggleKhan(d.id)} className="h-4 w-4 accent-brand" />
                    {d.name}
                  </label>
                </li>
              ))}
            </ul>
            {visible.length === 0 && <p className="text-sm text-muted">{t('noMatch')}</p>}
            <FieldError id="err-area" code={errors.area} />
          </fieldset>
        )}
        <div className={form.areaMode === 'khans' ? '' : 'lg:col-span-2'}>
          <KhanMap
            selected={selectedCodes}
            onToggle={(code) => {
              const d = districts.find((x) => x.code === code);
              if (d) toggleKhan(d.id);
            }}
            label={t('mapLabel')}
            failed={t('mapFailed')}
          />
          <p className="mt-1 text-xs text-muted">{t('mapHint')}</p>
        </div>
      </div>

      {form.areaMode === 'khans' && chosen.length > 0 && sangkats.length > 0 && (
        <details className="rounded-xl border border-line p-4">
          <summary className="cursor-pointer font-semibold">{t('sangkatTitle')}</summary>
          <p className="mt-1 text-sm text-muted">{t('sangkatBody')}</p>
          <div className="mt-3 grid gap-4">
            {chosen.map((d) => {
              const inside = sangkats.filter((s) => s.khanCode === d.code);
              const picked = inside.filter((s) => form.sangkats.includes(s.pcode)).length;
              return (
                <fieldset key={d.id} className="grid gap-1">
                  <legend className="font-semibold">
                    {d.name}{' '}
                    <span className="font-normal text-muted">
                      {picked === 0 ? t('allSangkats') : t('someSangkats', { count: picked, total: inside.length })}
                    </span>
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {inside.map((s) => (
                      <label
                        key={s.pcode}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1 text-sm ${form.sangkats.includes(s.pcode) ? 'border-brand bg-brand-soft' : 'border-line'}`}
                      >
                        <input type="checkbox" checked={form.sangkats.includes(s.pcode)} onChange={() => toggleSangkat(s.pcode)} className="accent-brand" />
                        {s.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            })}
          </div>
        </details>
      )}

      <CoveragePanel
        districtIds={form.areaMode === 'khans' ? form.districtIds : []}
        sangkatPcodes={form.areaMode === 'khans' && form.districtIds.length > 0 ? form.sangkats : []}
        businessTypeId={form.businessTypeId}
      />

      {areas && areas.comingSoon.length > 0 && (
        <section aria-labelledby="coming-title" className="rounded-lg border border-dashed border-line bg-surface p-3">
          <h2 id="coming-title" className="font-semibold">
            {t('comingTitle')}
          </h2>
          <p className="text-muted">{t('comingBody')}</p>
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
                    {on ? t('onWaitlist') : t('notify')}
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
