import { setRequestLocale } from 'next-intl/server';
import RunPage from '../../../../../components/runs/RunPage';

export default async function RunDetailPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <RunPage id={id} />;
}
