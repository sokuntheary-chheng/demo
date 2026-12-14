'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link, useRouter } from '../../i18n/navigation';
import { ApiRequestError } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { useBusinesses, useBusinessTypes, useCreateRun } from '../../lib/queries';
import { ErrorBox, Spinner } from '../ui';

export default function NewAnalysis() {
  const t = useTranslations() as Translate;
  const router = useRouter();
  const types = useBusinessTypes();
  const businesses = useBusinesses();
  const create = useCreateRun();
  const [name, setName] = useState('');
  const [typeId, setTypeId] = useState('');
  const [businessId, setBusinessId] = useState('');
  const [nameError, setNameError] = useState(false);

  const selectedType = typeId || types.data?.[0]?.id || '';
  const mine = (businesses.data ?? []).filter((b) => b.businessTypeId === selectedType);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const finalName = name.trim();
    if (!finalName) {
      setNameError(true);
      return;
    }
    setNameError(false);
    try {
      const run = await create.mutateAsync({
        name: finalName,
        businessTypeId: selectedType,
        ...(businessId ? { businessId } : {}),
      });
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

  return (
    <form onSubmit={submit} noValidate className="mx-auto max-w-2xl space-y-5 p-6">
      <div>
        <h1 className="text-2xl font-bold">{t('Wizard.newTitle')}</h1>
        <p className="text-muted">{t('Wizard.newIntro')}</p>
      </div>
      <div className="grid gap-4 rounded-xl border border-line bg-surface p-5">
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('Wizard.name')}</span>
          <input
            value={name}
            maxLength={150}
            aria-invalid={nameError ? true : undefined}
            onChange={(e) => setName(e.target.value)}
            className={`rounded-lg border bg-surface px-3 py-2 ${nameError ? 'border-danger' : 'border-line'}`}
          />
          {nameError && (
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
                {b.name}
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
      </div>
      {create.isError && <ErrorBox message={limit ? t('Wizard.draftLimit') : t('Auth.errors.generic')} />}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={create.isPending || !selectedType}
          className="rounded-lg bg-brand px-5 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {t('Wizard.create')}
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
