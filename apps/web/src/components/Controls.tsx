'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createAnalysisSchema } from '@where2open/contracts';
import { radiusNote } from '@where2open/scoring';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { fieldErrorText } from '../lib/form-errors';
import type { Translate } from '../lib/format';
import { POP_STEPS } from '../lib/geo';
import { radiusOptions, recommendedText } from '../lib/radius';
import type { BusinessType } from '../lib/types';
import { useDisplay } from '../lib/use-display';
import type { LayerName, LayerStatuses } from './MapView';
import { Section, Spinner } from './ui';

interface Props {
  types: BusinessType[];
  typeId: string;
  onType: (id: string) => void;
  radiusM: number;
  onRadius: (r: number) => void;
  layersOn: Record<LayerName, boolean>;
  onLayer: (name: LayerName, on: boolean) => void;
  statuses: LayerStatuses;
  onScoreCoords: (lng: number, lat: number) => void;
  busy: boolean;
  onLoadDemo: () => void;
  demo: { status: 'idle' | 'loading' | 'error'; message?: string };
}

const LAYER_NAMES: LayerName[] = ['competitors', 'education', 'khans', 'popgrid', 'streets'];

const coordinatesSchema = createAnalysisSchema.pick({ lat: true, lng: true });

export default function Controls({
  types,
  typeId,
  onType,
  radiusM,
  onRadius,
  layersOn,
  onLayer,
  statuses,
  onScoreCoords,
  busy,
  onLoadDemo,
  demo,
}: Props) {
  const t = useTranslations() as Translate;
  const display = useDisplay();
  const note = radiusNote(radiusM);
  const options = radiusOptions(t);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(coordinatesSchema) });

  const submitCoords = handleSubmit((values) => onScoreCoords(values.lng, values.lat));
  const latError = fieldErrorText(t, errors.lat, 'lat');
  const lngError = fieldErrorText(t, errors.lng, 'lng');

  return (
    <div className="space-y-3">
      <Section title={t('Controls.step1')}>
        <label htmlFor="type" className="sr-only">
          {t('Controls.businessType')}
        </label>
        <select
          id="type"
          value={typeId}
          onChange={(e) => onType(e.target.value)}
          className="w-full rounded-lg border border-line bg-surface px-3 py-2"
        >
          {types.map((type) => (
            <option key={type.id} value={type.id}>
              {type.isTuned ? type.name : t('Wizard.previewSuffix', { name: type.name })}
            </option>
          ))}
        </select>
        <p className="mt-2 text-xs text-muted">{t('Controls.presetNote')}</p>
        <div className="mt-3">
          <label htmlFor="radius" className="mb-1 block text-xs font-semibold text-ink-soft">
            {t('Controls.radiusLabel')}
          </label>
          <select
            id="radius"
            value={radiusM}
            onChange={(e) => onRadius(Number(e.target.value))}
            className="w-full rounded-lg border border-line bg-surface px-3 py-2"
          >
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {note && (
            <p role="note" className="mt-1.5 rounded-md bg-amber-soft px-2 py-1.5 text-xs text-amber">
              {note.message}
            </p>
          )}
          <p className="mt-1 text-xs text-muted">{recommendedText(t)}</p>
        </div>
      </Section>

      <Section title={t('Controls.step2')}>
        <ul className="space-y-1.5">
          {LAYER_NAMES.map((name) => {
            const s = statuses[name];
            return (
              <li key={name}>
                <label className="flex cursor-pointer items-start gap-2">
                  <input
                    type="checkbox"
                    checked={layersOn[name]}
                    onChange={(e) => onLayer(name, e.target.checked)}
                    className="mt-1 h-4 w-4 accent-brand"
                  />
                  <span>
                    {t(`Controls.layers.${name}`)}
                    {layersOn[name] && s.state === 'loading' && (
                      <span className="ml-2">
                        <Spinner label={t('Controls.layerLoading')} />
                      </span>
                    )}
                    {layersOn[name] && s.state === 'ready' && (
                      <span className="ml-2 text-xs text-muted">
                        {t('Controls.layerShown', { count: display.number(s.count) })}
                        {s.truncated ? t('Controls.layerTruncated') : ''}
                      </span>
                    )}
                  </span>
                </label>
                {layersOn[name] && s.state === 'error' && (
                  <p role="alert" className="ml-6 text-xs text-danger">
                    {s.message}
                  </p>
                )}
                {layersOn[name] && s.state === 'zoom' && <p className="ml-6 text-xs text-muted">{s.message}</p>}
              </li>
            );
          })}
        </ul>
        {layersOn.popgrid && (
          <div className="mt-3" aria-label={t('Controls.legendLabel')}>
            <p className="mb-1 text-xs font-semibold text-ink-soft">{t('Controls.legendTitle')}</p>
            <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
              {POP_STEPS.map((s) => (
                <li key={s.key} className="flex items-center gap-1">
                  <span
                    aria-hidden
                    className="inline-block h-3 w-3 rounded-sm border border-line"
                    style={{ background: s.color }}
                  />
                  {t(`Controls.popSteps.${s.key}`)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      <Section title={t('Controls.step3')}>
        <p className="text-muted">{t('Controls.clickToScore')}</p>
        <button
          type="button"
          onClick={onLoadDemo}
          disabled={demo.status === 'loading'}
          className="mt-3 w-full rounded-lg border border-brand bg-surface px-3 py-2 font-semibold text-brand hover:bg-brand-soft disabled:opacity-60"
        >
          {t('Controls.loadDemo')}
        </button>
        {demo.status === 'loading' && (
          <p className="mt-1">
            <Spinner label={t('Controls.loadingDemo')} />
          </p>
        )}
        {demo.message && (
          <p
            role={demo.status === 'error' ? 'alert' : 'status'}
            className={`mt-1 text-xs ${demo.status === 'error' ? 'text-danger' : 'text-muted'}`}
          >
            {demo.message}
          </p>
        )}
        <form
          onSubmit={submitCoords}
          noValidate
          className="mt-3 grid grid-cols-2 gap-2"
          aria-label={t('Controls.coordsForm')}
        >
          <div>
            <label htmlFor="lat" className="mb-1 block text-xs font-semibold text-ink-soft">
              {t('Controls.latitude')}
            </label>
            <input
              id="lat"
              inputMode="decimal"
              {...register('lat', { valueAsNumber: true })}
              aria-invalid={!!latError}
              placeholder="11.5528"
              className="w-full rounded-lg border border-line px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="lng" className="mb-1 block text-xs font-semibold text-ink-soft">
              {t('Controls.longitude')}
            </label>
            <input
              id="lng"
              inputMode="decimal"
              {...register('lng', { valueAsNumber: true })}
              aria-invalid={!!lngError}
              placeholder="104.9255"
              className="w-full rounded-lg border border-line px-3 py-2"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="col-span-2 rounded-lg bg-brand px-3 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {t('Controls.scoreCoords')}
          </button>
          {(latError || lngError) && (
            <p role="alert" className="col-span-2 text-xs text-danger">
              {[latError, lngError].filter(Boolean).join(' ')}
            </p>
          )}
        </form>
      </Section>
    </div>
  );
}
