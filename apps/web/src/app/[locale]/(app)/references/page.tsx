import { setRequestLocale } from 'next-intl/server';
import References from '../../../../components/pages/References';

export default async function ReferencesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <References />;
}
