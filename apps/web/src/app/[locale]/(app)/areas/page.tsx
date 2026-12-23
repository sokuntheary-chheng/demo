import { setRequestLocale } from 'next-intl/server';
import AreaExplorer from '../../../../components/areas/AreaExplorer';

export default async function AreasPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <AreaExplorer />;
}
