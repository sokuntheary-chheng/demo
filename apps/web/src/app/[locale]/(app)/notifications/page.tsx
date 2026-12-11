import { setRequestLocale } from 'next-intl/server';
import PlannedPage from '../../../../components/pages/PlannedPage';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PlannedPage page="notifications" task="R-05" />;
}
