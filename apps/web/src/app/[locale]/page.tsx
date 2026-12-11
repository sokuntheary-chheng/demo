import { setRequestLocale } from 'next-intl/server';
import LandingView from '../../components/pages/LandingView';
import PublicHeader from '../../components/pages/PublicHeader';

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <>
      <PublicHeader />
      <LandingView />
    </>
  );
}
