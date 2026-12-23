'use client';

import type { RunView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useRouter } from '../../i18n/navigation';
import { ApiRequestError } from '../../lib/api';
import { useAutosave } from '../../lib/autosave';
import type { Translate } from '../../lib/format';
import { useAreas, useBusinessTypes, useDeleteRun, useGenerateRun, useRun, useUpdateRun } from '../../lib/queries';
import { formFromRun, STEP_IDS, toInputs, validateStep, type FormErrors, type WizardForm } from '../../lib/wizard';
import { ErrorBox, Spinner } from '../ui';
import DeleteDraftDialog from './DeleteDraftDialog';
import Stepper from './Stepper';
import { AreaStep, BudgetStep, BusinessStep, CustomersStep, PreferencesStep, ReviewStep } from './steps';

function payload(form: WizardForm, step: number) {
  const name = form.name.trim();
  return { step, inputs: toInputs(form), ...(name ? { name } : {}) };
}

function Wizard({ run, initialStep }: { run: RunView; initialStep: number }) {
  const t = useTranslations() as Translate;
  const router = useRouter();
  const types = useBusinessTypes();
  const areas = useAreas();
  const update = useUpdateRun(run.id);
  const remove = useDeleteRun();
  const generate = useGenerateRun();
  const [generateError, setGenerateError] = useState<'quota' | 'failed' | null>(null);
  const [form, setForm] = useState<WizardForm>(() => formFromRun(run));
  const [step, setStep] = useState(initialStep);
  const [errors, setErrors] = useState<FormErrors>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  const type = types.data?.find((b) => b.id === run.businessTypeId);
  const stepId = STEP_IDS[step - 1];
  const value = useMemo(() => payload(form, step), [form, step]);
  const { status, markSaved } = useAutosave(value, true, (v) => update.mutateAsync(v));

  useEffect(() => {
    window.history.replaceState(null, '', `${window.location.pathname}?step=${step}`);
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  const change = (patch: Partial<WizardForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors({});
  };

  async function goTo(next: number, check = true) {
    if (check && next > step) {
      const found = validateStep(stepId, form);
      if (Object.keys(found).length) {
        setErrors(found);
        return;
      }
    }
    const body = payload(form, next);
    try {
      await update.mutateAsync(body);
      markSaved(body);
      setErrors({});
      setStep(next);
    } catch {
      return;
    }
  }

  async function saveAndClose() {
    try {
      await update.mutateAsync(payload(form, step));
      router.push('/dashboard');
    } catch {
      return;
    }
  }

  async function generateRun() {
    setGenerateError(null);
    try {
      await update.mutateAsync(payload(form, STEP_IDS.length));
      await generate.mutateAsync(run.id);
      router.push(`/analyses/${run.id}`);
    } catch (e) {
      setGenerateError(e instanceof ApiRequestError && e.code === 'quota_exceeded' ? 'quota' : 'failed');
    }
  }

  const stepProps = { form, errors, update: change };
  const statusText =
    status === 'saving'
      ? t('Wizard.saving')
      : status === 'saved'
        ? t('Wizard.saved')
        : status === 'error'
          ? t('Wizard.saveFailed')
          : '';

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{t('Wizard.stepOf', { n: step, total: STEP_IDS.length })}</p>
          <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold outline-none">
            {t(`Wizard.heading.${stepId}`)}
          </h1>
        </div>
        <p role="status" aria-live="polite" className={`text-sm ${status === 'error' ? 'text-danger' : 'text-muted'}`}>
          {statusText}
        </p>
      </div>

      <Stepper step={step} onGo={(n) => void goTo(n, false)} />

      <section aria-labelledby="wizard-step" className="rounded-xl border border-line bg-surface p-5">
        {stepId === 'business' && <BusinessStep {...stepProps} type={type} />}
        {stepId === 'customers' && <CustomersStep {...stepProps} type={type} />}
        {stepId === 'budget' && <BudgetStep {...stepProps} />}
        {stepId === 'area' && <AreaStep {...stepProps} areas={areas.data} businessTypeId={run.businessTypeId} />}
        {stepId === 'preferences' && <PreferencesStep {...stepProps} type={type} />}
        {stepId === 'review' && (
          <ReviewStep
            form={form}
            areas={areas.data}
            type={type}
            onGo={(n) => void goTo(n, false)}
            onSaveClose={() => void saveAndClose()}
            onGenerate={() => void generateRun()}
            generating={generate.isPending}
            generateError={generateError}
          />
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {step > 1 && (
            <button
              type="button"
              onClick={() => void goTo(step - 1, false)}
              className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:bg-brand-soft"
            >
              {t('Wizard.back')}
            </button>
          )}
          <button
            type="button"
            onClick={() => void saveAndClose()}
            className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:bg-brand-soft"
          >
            {t('Wizard.cancel')}
          </button>
          <DeleteDraftDialog
            busy={remove.isPending}
            onConfirm={async () => {
              await remove.mutateAsync(run.id).catch(() => undefined);
              router.push('/dashboard');
            }}
          />
        </div>
        {step < STEP_IDS.length && (
          <button
            type="button"
            onClick={() => void goTo(step + 1)}
            className="rounded-lg bg-brand px-5 py-2 font-semibold text-white hover:bg-brand-dark"
          >
            {step === STEP_IDS.length - 1 ? t('Wizard.toReview') : t('Wizard.next')}
          </button>
        )}
      </div>
      {update.isError && <ErrorBox message={t('Wizard.saveFailed')} />}
    </div>
  );
}

export default function WizardShell({ id, initialStep }: { id: string; initialStep?: number }) {
  const t = useTranslations();
  const run = useRun(id);

  if (run.isPending)
    return (
      <div className="p-6">
        <Spinner label={t('Common.loading')} />
      </div>
    );
  if (run.isError || !run.data) {
    const missing = run.error instanceof ApiRequestError && run.error.status === 404;
    return (
      <div className="mx-auto max-w-xl space-y-3 p-6">
        <ErrorBox
          message={missing ? t('Wizard.notFound') : t('Wizard.loadFailed')}
          onRetry={missing ? undefined : () => void run.refetch()}
        />
        <Link href="/dashboard" className="font-semibold text-brand">
          {t('Wizard.toDashboard')}
        </Link>
      </div>
    );
  }
  if (run.data.status !== 'draft') {
    return (
      <div className="mx-auto max-w-xl space-y-3 p-6">
        <p>{t('Wizard.notEditable')}</p>
        <Link href="/dashboard" className="font-semibold text-brand">
          {t('Wizard.toDashboard')}
        </Link>
      </div>
    );
  }
  const start = Math.min(Math.max(initialStep ?? run.data.step, 1), STEP_IDS.length);
  return <Wizard run={run.data} initialStep={start} />;
}
