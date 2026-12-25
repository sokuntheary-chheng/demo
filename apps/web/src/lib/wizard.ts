import { areaSelection, budgetSchema, type DraftInputs, type RunView } from '@where2open/contracts';
import { DEFAULT_RADIUS_M, isSupportedRadius, type WishKey } from '@where2open/scoring';

export const STEP_IDS = ['business', 'customers', 'budget', 'area', 'preferences', 'review'] as const;
export type StepId = (typeof STEP_IDS)[number];

export const MAX_CUSTOMERS = 8;

export interface WizardForm {
  name: string;
  businessTypeId: string;
  customers: string[];
  /** One of `customers`, or empty. */
  primary: string;
  minText: string;
  maxText: string;
  currency: 'USD' | 'KHR';
  areaMode: 'city' | 'khans';
  districtIds: string[];
  /** Optional narrowing of chosen districts. A chosen district with none listed is searched whole. */
  sangkats: string[];
  radiusM: number;
  note: string;
  /** "What matters most": each tick raises one scoring factor. Empty means the business type's usual weights. */
  wishes: WishKey[];
}

export type FieldCode = 'name_required' | 'customers_required' | 'budget_number' | 'budget_range' | 'khans_required';
export type FormErrors = Partial<Record<'name' | 'customers' | 'min' | 'max' | 'area', FieldCode>>;

export function formFromRun(run: RunView): WizardForm {
  const { targetCustomers, primaryCustomer, budget, area, preferences } = run.inputs;
  const selection = areaSelection(area);
  return {
    name: run.name,
    businessTypeId: run.businessTypeId,
    customers: targetCustomers ?? [],
    primary: primaryCustomer ?? '',
    minText: budget?.min === undefined ? '' : String(budget.min),
    maxText: budget?.max === undefined ? '' : String(budget.max),
    currency: budget?.currency ?? 'USD',
    areaMode: selection.districtIds.length ? 'khans' : 'city',
    districtIds: selection.districtIds,
    sangkats: selection.sangkatPcodes,
    radiusM: preferences?.radiusM ?? DEFAULT_RADIUS_M,
    note: preferences?.note ?? '',
    wishes: preferences?.wishes ?? [],
  };
}

/** A blank field is "not set"; anything else must be a plain non-negative number. */
export function parseMoney(text: string): number | undefined | 'invalid' {
  const trimmed = text.trim().replace(/,/g, '');
  if (trimmed === '') return undefined;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 ? value : 'invalid';
}

export function validateStep(step: StepId, form: WizardForm): FormErrors {
  const errors: FormErrors = {};
  if (step === 'business' && form.name.trim() === '') errors.name = 'name_required';
  if (step === 'customers' && form.customers.length === 0) errors.customers = 'customers_required';
  if (step === 'area' && form.areaMode === 'khans' && form.districtIds.length === 0) errors.area = 'khans_required';
  if (step === 'budget') {
    const min = parseMoney(form.minText);
    const max = parseMoney(form.maxText);
    if (min === 'invalid') errors.min = 'budget_number';
    if (max === 'invalid') errors.max = 'budget_number';
    if (typeof min === 'number' && typeof max === 'number' && min > max) errors.max = 'budget_range';
  }
  return errors;
}

/** Only the sections that are valid right now, so autosave never sends a half-typed value. */
export function toInputs(form: WizardForm): DraftInputs {
  const narrowed = form.areaMode === 'khans' && form.districtIds.length > 0;
  const inputs: DraftInputs = {
    targetCustomers: form.customers,
    primaryCustomer: form.customers.includes(form.primary) ? form.primary : null,
    area: {
      city: 'phnom-penh',
      ...(narrowed ? { districtIds: form.districtIds } : {}),
      ...(narrowed && form.sangkats.length > 0 ? { sangkatPcodes: form.sangkats } : {}),
    },
    preferences: {
      ...(isSupportedRadius(form.radiusM) ? { radiusM: form.radiusM } : {}),
      ...(form.note.trim() ? { note: form.note.trim() } : {}),
      ...(form.wishes.length > 0 ? { wishes: form.wishes } : {}),
    },
  };
  const min = parseMoney(form.minText);
  const max = parseMoney(form.maxText);
  if (min !== 'invalid' && max !== 'invalid') {
    const budget = budgetSchema.safeParse({
      ...(min === undefined ? {} : { min }),
      ...(max === undefined ? {} : { max }),
      currency: form.currency,
    });
    if (budget.success) inputs.budget = budget.data;
  }
  return inputs;
}

/** Steps that still need an answer before the review can be generated. */
export function incompleteSteps(form: WizardForm): StepId[] {
  return (['business', 'customers', 'budget', 'area'] as const).filter((s) => Object.keys(validateStep(s, form)).length > 0);
}

export type StepStatus = 'current' | 'done' | 'attention' | 'todo';

/** A step is done only when it has been reached and its answers pass validation. */
export function stepStatus(id: StepId, form: WizardForm, current: number, reached: number): StepStatus {
  const n = STEP_IDS.indexOf(id) + 1;
  if (n === current) return 'current';
  if (n > reached) return 'todo';
  if (Object.keys(validateStep(id, form)).length > 0) return 'attention';
  return id === 'review' ? 'todo' : 'done';
}
