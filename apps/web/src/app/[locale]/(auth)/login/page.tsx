import { setRequestLocale } from 'next-intl/server';
import { landingMetadata } from '../../../../components/landing/metadata';
import LandingPage from '../../../../components/pages/LandingPage';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return landingMetadata((await params).locale);
}

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string }>;
}) {
  setRequestLocale((await params).locale);
  const { next } = await searchParams;
  return <LandingPage initialAuth="login" next={next} />;
}
