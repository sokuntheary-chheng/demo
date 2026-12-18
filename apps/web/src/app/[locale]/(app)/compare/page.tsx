import { setRequestLocale } from 'next-intl/server';
import { NewComparison } from '../../../../components/compare/ComparePage';

export default async function ComparePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <NewComparison />;
}
