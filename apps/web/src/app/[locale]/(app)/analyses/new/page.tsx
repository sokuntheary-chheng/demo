import { setRequestLocale } from 'next-intl/server';
import NewAnalysis from '../../../../../components/wizard/NewAnalysis';

export default async function NewAnalysisPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <NewAnalysis />;
}
