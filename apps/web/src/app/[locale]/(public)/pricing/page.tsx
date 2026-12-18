import { getTranslations, setRequestLocale } from 'next-intl/server';
import PricingView from '../../../../components/pages/PricingView';

export default async function PricingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await getTranslations('Pricing');
  return <PricingView />;
}
