'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { evaluateRunSchema } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Link, useRouter } from '../../i18n/navigation';
import { ApiRequestError } from '../../lib/api';
import { fieldErrorText } from '../../lib/form-errors';
import type { Translate } from '../../lib/format';
import { radiusOptions } from '../../lib/radius';
import { useAreas, useBusinesses, useBusinessTypes, useEvaluate } from '../../lib/queries';
import { ErrorBox, Spinner } from '../ui';

const LocationPicker = dynamic(() => import('./LocationPicker'), {
  ssr: false,
  loading: () => <div className="h-72 rounded-lg bg-canvas" />,
});

const formSchema = evaluateRunSchema.pick({ name: true, lng: true, lat: true });
type FormValues = z.infer<typeof formSchema>;

export default function EvaluateForm() {
  const t = useTranslations() as Translate;
  const router = useRouter();
  const types = useBusinessTypes();
  const areas = useAreas();
  const businesses = useBusinesses();
  const evaluate = useEvaluate();
  const [typeId, setTypeId] = useState('');
  const [businessId, setBusinessId] = useState('');
  const [radiusM, setRadiusM] = useState(1000);
  const [districtId, setDistrictId] = useState('');
  const [error, setError] = useState<'quota' | 'saved' | 'outside' | 'failed' | null>(null);
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema) });

  const lng = watch('lng');
  const lat = watch('lat');
  const picked = Number.isFinite(lng) && Number.isFinite(lat) ? { lng, lat } : null;
  const selectedType = typeId || types.data?.[0]?.id || '';
  const mine = (businesses.data ?? []).filter((b) => b.businessTypeId === selectedType);

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const run = await evaluate.mutateAsync({
        ...values,
        businessTypeId: selectedType,
        radiusM,
        ...(businessId ? { businessId } : {}),
        ...(districtId ? { districtId } : {}),
      });
      router.push(`/analyses/${run.id}`);
    } catch (e) {
      const code = e instanceof ApiRequestError ? e.code : '';
      setError(code === 'quota_exceeded' ? 'quota' : code === 'saved_limit' ? 'saved' : code === 'outside_service_area' ? 'outside' : 'failed');
    }
  });

  if (types.isPending)
    return (
      <div className="p-6">
        <Spinner label={t('Common.loading')} />
      </div>
    );

  return (
    <form onSubmit={onSubmit} noValidate className="mx-auto max-w-3xl space-y-5 p-6">
      <div>
        <h1 className="text-2xl font-bold">{t('Evaluate.title')}</h1>
        <p className="text-muted">{t('Evaluate.intro')}</p>
      </div>

      <section className="grid gap-4 rounded-xl border border-line bg-surface p-5">
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('Wizard.name')}</span>
          <input
            maxLength={150}
            aria-invalid={errors.name ? true : undefined}
            className={`rounded-lg border px-3 py-2 ${errors.name ? 'border-danger' : 'border-line'}`}
            {...register('name')}
          />
          {errors.name && (
            <p role="alert" className="text-xs text-danger">
              {t('Wizard.errors.name_required')}
            </p>
          )}
        </label>
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('Wizard.type')}</span>
          <select
            value={selectedType}
            onChange={(e) => {
              setTypeId(e.target.value);
              setBusinessId('');
            }}
            className="rounded-lg border border-line bg-surface px-3 py-2"
          >
            {types.data?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.isTuned ? b.name : t('Wizard.previewSuffix', { name: b.name })}
              </option>
            ))}
          </select>
        </label>
        {mine.length > 0 && (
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
      </section>

      <section aria-labelledby="where" className="grid gap-3 rounded-xl border border-line bg-surface p-5">
        <h2 id="where" className="font-semibold">
          {t('Evaluate.where')}
        </h2>
        <p className="text-muted">{t('Evaluate.whereHint')}</p>
        <LocationPicker
          label={t('Evaluate.mapLabel')}
          value={picked}
          onPick={(x, y) => {
            setValue('lng', Number(x.toFixed(6)), { shouldValidate: true });
            setValue('lat', Number(y.toFixed(6)), { shouldValidate: true });
          }}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1">
            <span className="font-medium text-ink-soft">{t('Controls.latitude')}</span>
            <input
              inputMode="decimal"
              aria-invalid={errors.lat ? true : undefined}
              className={`rounded-lg border px-3 py-2 ${errors.lat ? 'border-danger' : 'border-line'}`}
              {...register('lat', { valueAsNumber: true })}
            />
            {errors.lat && (
              <p role="alert" className="text-xs text-danger">
                {fieldErrorText(t, errors.lat, 'lat')}
              </p>
            )}
          </label>
          <label className="grid gap-1">
            <span className="font-medium text-ink-soft">{t('Controls.longitude')}</span>
            <input
              inputMode="decimal"
              aria-invalid={errors.lng ? true : undefined}
              className={`rounded-lg border px-3 py-2 ${errors.lng ? 'border-danger' : 'border-line'}`}
              {...register('lng', { valueAsNumber: true })}
            />
            {errors.lng && (
              <p role="alert" className="text-xs text-danger">
                {fieldErrorText(t, errors.lng, 'lng')}
              </p>
            )}
          </label>
        </div>
      </section>

      <section className="grid gap-3 rounded-xl border border-line bg-surface p-5 sm:grid-cols-2">
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('Wizard.prefs.radius')}</span>
          <select
            value={radiusM}
            onChange={(e) => setRadiusM(Number(e.target.value))}
            className="rounded-lg border border-line bg-surface px-3 py-2"
          >
            {radiusOptions(t).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('Evaluate.searchArea')}</span>
          <select
            value={districtId}
            onChange={(e) => setDistrictId(e.target.value)}
            className="rounded-lg border border-line bg-surface px-3 py-2"
          >
            <option value="">{t('Wizard.area.whole')}</option>
            {areas.data?.districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-muted sm:col-span-2">{t('Evaluate.searchAreaHint')}</p>
      </section>

      {error === 'quota' && (
        <div role="alert" className="rounded-lg border border-amber/40 bg-amber-soft p-3">
          <p className="font-semibold">{t('Wizard.review.quotaTitle')}</p>
          <p>{t('Wizard.review.quotaBody')}</p>
          <Link href="/subscription" className="mt-1 inline-block font-semibold text-brand">
            {t('Wizard.review.upgrade')}
          </Link>
        </div>
      )}
      {error === 'saved' && (
        <div role="alert" className="rounded-lg border border-amber/40 bg-amber-soft p-3">
          <p className="font-semibold">{t('Wizard.review.savedTitle')}</p>
          <p>{t('Wizard.review.savedBody')}</p>
        </div>
      )}
      {error === 'outside' && <ErrorBox message={t('Evaluate.outside')} />}
      {error === 'failed' && <ErrorBox message={t('Wizard.review.generateFailed')} />}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={evaluate.isPending}
          className="rounded-lg bg-brand px-5 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {evaluate.isPending ? t('Wizard.review.generating') : t('Evaluate.submit')}
        </button>
        <Link
          href="/dashboard"
          className="rounded-lg border border-line bg-surface px-5 py-2 font-semibold hover:bg-brand-soft"
        >
          {t('Wizard.cancelNew')}
        </Link>
        <span className="text-muted">{t('Wizard.review.generateNote')}</span>
      </div>
    </form>
  );
}
