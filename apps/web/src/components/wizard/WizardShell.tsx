'use client';

import type { RunView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useRouter } from '../../i18n/navigation';
import { ApiRequestError } from '../../lib/api';
import { useAutosave } from '../../lib/autosave';
import type { Translate } from '../../lib/format';
import { useAreas, useBusinessTypes, useDeleteRun, useGenerateRun, useRun, useUpdateRun } from '../../lib/queries';
import { formFromRun, incompleteSteps, STEP_IDS, toInputs, validateStep, type FormErrors, type WizardForm } from '../../lib/wizard';
import { ErrorBox, Spinner } from '../ui';
import DeleteDraftDialog from './DeleteDraftDialog';
import Stepper from './Stepper';
import AreaStep from './AreaStep';
import { BudgetStep, BusinessStep, CustomersStep, PreferencesStep, ReviewStep } from './steps';

function payload(form: WizardForm, step: number, savedType: string) {
  const name = form.name.trim();
  return {
    step,
    inputs: toInputs(form),
    ...(name ? { name } : {}),
    ...(form.businessTypeId !== savedType ? { businessTypeId: form.businessTypeId } : {}),
  };
}

function Wizard({ run, initialStep }: { run: RunView; initialStep: number }) {
  const t = useTranslations() as Translate;
  const router = useRouter();
  const types = useBusinessTypes();
  const areas = useAreas();
  const update = useUpdateRun(run.id);
  const remove = useDeleteRun();
  const generate = useGenerateRun();
  const [generateError, setGenerateError] = useState<'quota' | 'saved' | 'failed' | null>(null);
  const [form, setForm] = useState<WizardForm>(() => formFromRun(run));
  const [step, setStep] = useState(initialStep);
  const [reached, setReached] = useState(Math.max(initialStep, run.step));
  const [errors, setErrors] = useState<FormErrors>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  const type = types.data?.find((b) => b.id === form.businessTypeId);
  const stepId = STEP_IDS[step - 1];
  const value = useMemo(() => payload(form, step, run.businessTypeId), [form, step, run.businessTypeId]);
  const { status, markSaved } = useAutosave(value, true, (v) => update.mutateAsync(v));

  useEffect(() => {
    setReached((r) => Math.max(r, step));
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
    const body = payload(form, next, run.businessTypeId);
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
      await update.mutateAsync(payload(form, step, run.businessTypeId));
      router.push('/dashboard');
    } catch {
      return;
    }
  }

  async function generateRun() {
    setGenerateError(null);
    try {
      await update.mutateAsync(payload(form, STEP_IDS.length, run.businessTypeId));
      await generate.mutateAsync(run.id);
      router.push(`/analyses/${run.id}`);
    } catch (e) {
      setGenerateError(e instanceof ApiRequestError && e.code === 'quota_exceeded' ? 'quota' : e instanceof ApiRequestError && e.code === 'saved_limit' ? 'saved' : 'failed');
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

  const secondary = 'rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:bg-brand-soft';
  const primary = 'rounded-lg bg-brand px-5 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-50';

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{t('Wizard.stepOf', { n: step, total: STEP_IDS.length })}</p>
          <h1 id="wizard-step" ref={heading} tabIndex={-1} className="text-2xl font-bold outline-none sm:text-3xl">
            {t(`Wizard.heading.${stepId}`)}
          </h1>
          <p className="mt-1 max-w-2xl text-muted">{t(`Wizard.describe.${stepId}`)}</p>
        </div>
        <p role="status" aria-live="polite" className={`text-sm ${status === 'error' ? 'text-danger' : 'text-muted'}`}>
          {statusText}
          {status === 'error' && (
            <button
              type="button"
              onClick={() => void update.mutateAsync(value).then(() => markSaved(value)).catch(() => undefined)}
              className="ml-2 font-semibold text-brand"
            >
              {t('Wizard.retry')}
            </button>
          )}
        </p>
      </div>

      <Stepper step={step} reached={reached} form={form} onGo={(n) => void goTo(n, false)} />

      <section aria-labelledby="wizard-step" className="rounded-xl border border-line bg-surface p-4 sm:p-6">
        {stepId === 'business' && <BusinessStep {...stepProps} types={types.data ?? []} />}
        {stepId === 'customers' && <CustomersStep {...stepProps} type={type} />}
        {stepId === 'budget' && <BudgetStep {...stepProps} />}
        {stepId === 'area' && <AreaStep {...stepProps} areas={areas.data} />}
        {stepId === 'preferences' && <PreferencesStep {...stepProps} type={type} />}
        {stepId === 'review' && (
          <ReviewStep form={form} areas={areas.data} type={type} onGo={(n) => void goTo(n, false)} generateError={generateError} />
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {step > 1 && (
            <button type="button" onClick={() => void goTo(step - 1, false)} className={secondary}>
              {t('Wizard.back')}
            </button>
          )}
          <button type="button" onClick={() => void saveAndClose()} className={secondary}>
            {t('Wizard.cancel')}
          </button>
        </div>
        {step < STEP_IDS.length ? (
          <button type="button" onClick={() => void goTo(step + 1)} className={primary}>
            {step === STEP_IDS.length - 1 ? t('Wizard.toReview') : t('Wizard.next')}
          </button>
        ) : (
          <button
            type="button"
            disabled={incompleteSteps(form).length > 0 || generate.isPending}
            aria-describedby="generate-note"
            onClick={() => void generateRun()}
            className={primary}
          >
            {generate.isPending ? t('Wizard.review.generating') : t('Wizard.review.generate')}
          </button>
        )}
      </div>
      <div className="border-t border-line pt-3 text-sm">
        <DeleteDraftDialog
          busy={remove.isPending}
          onConfirm={async () => {
            await remove.mutateAsync(run.id).catch(() => undefined);
            router.push('/dashboard');
          }}
        />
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
