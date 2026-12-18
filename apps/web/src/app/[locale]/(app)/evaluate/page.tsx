import { setRequestLocale } from 'next-intl/server';
import EvaluateForm from '../../../../components/evaluate/EvaluateForm';

export default async function EvaluatePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <EvaluateForm />;
}
