import { setRequestLocale } from 'next-intl/server';
import SharedReportPage from '../../../../../components/reports/SharedReportPage';

export default async function SharedPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  return <SharedReportPage token={token} />;
}
