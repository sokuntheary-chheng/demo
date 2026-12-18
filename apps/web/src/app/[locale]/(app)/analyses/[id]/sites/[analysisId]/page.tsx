import { setRequestLocale } from 'next-intl/server';
import SiteDetails from '../../../../../../../components/runs/SiteDetails';

export default async function SiteDetailsPage({
  params,
}: {
  params: Promise<{ locale: string; id: string; analysisId: string }>;
}) {
  const { locale, id, analysisId } = await params;
  setRequestLocale(locale);
  return <SiteDetails runId={id} analysisId={analysisId} />;
}
