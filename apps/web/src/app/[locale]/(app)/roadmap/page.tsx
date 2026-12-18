import { setRequestLocale } from 'next-intl/server';
import Roadmap from '../../../../components/pages/Roadmap';

export default async function RoadmapPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Roadmap />;
}
