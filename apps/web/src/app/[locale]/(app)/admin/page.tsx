import { setRequestLocale } from 'next-intl/server';
import Admin from '../../../../components/pages/Admin';

export default async function AdminPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Admin />;
}
