import { setRequestLocale } from 'next-intl/server';
import Help from '../../../../components/pages/Help';

export default async function HelpPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Help />;
}
