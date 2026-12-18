import { setRequestLocale } from 'next-intl/server';
import { ReportPage } from '../../../../../components/reports/ReportPage';

export default async function ReportDetailPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <ReportPage id={id} />;
}
