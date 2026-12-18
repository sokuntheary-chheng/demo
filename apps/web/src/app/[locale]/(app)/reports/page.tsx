import { setRequestLocale } from 'next-intl/server';
import Reports from '../../../../components/pages/Reports';

export default async function ReportsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Reports />;
}
