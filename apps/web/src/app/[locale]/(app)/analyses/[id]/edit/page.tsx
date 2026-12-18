import { setRequestLocale } from 'next-intl/server';
import WizardShell from '../../../../../../components/wizard/WizardShell';

export default async function EditAnalysisPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ step?: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const { step } = await searchParams;
  const initial = Number(step);
  return <WizardShell id={id} initialStep={Number.isInteger(initial) ? initial : undefined} />;
}
