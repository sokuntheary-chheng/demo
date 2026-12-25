import { setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';
import References from '../../../../components/pages/References';

export default async function ReferencesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <Suspense>
      <References />
    </Suspense>
  );
}
