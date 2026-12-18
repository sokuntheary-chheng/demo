import { setRequestLocale } from 'next-intl/server';
import { SavedComparison } from '../../../../../components/compare/ComparePage';

export default async function SavedComparisonPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <SavedComparison id={id} />;
}
