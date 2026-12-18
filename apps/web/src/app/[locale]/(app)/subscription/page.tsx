import { setRequestLocale } from 'next-intl/server';
import Subscription from '../../../../components/pages/Subscription';

export default async function SubscriptionPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Subscription />;
}
