import { setRequestLocale } from 'next-intl/server';
import Workbench from '../../../../components/Workbench';

export default async function AnalyzePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Workbench />;
}
